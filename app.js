/**
 * =====================================================================
 * CONFIGURACIÓN DE LA CLÍNICA (REEMPLAZAR POR CLIENTE)
 * =====================================================================
 */
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyOgL8TM4elIhsTO2R_wiDLKCMihBZLeELWaUUCEnnCHlIGMmb4lhqMCCELL_CXRK4a_Q/exec';

// Estado en memoria
const state = {
  config: {
    clinic_name: 'Clínica Dental',
    clinic_phone: '',
    timezone: 'America/Mexico_City',
    slot_interval_min: 30,
    buffer_min: 0,
    min_notice_hours: 2,
    max_days_ahead: 45,
    address: '',
    map_url: ''
  },
  services: [],
  hours: [],
  closedDays: [],
  busySlots: [],
  selectedService: null,
  selectedDate: '',
  selectedTime: '',
  serverDate: '',
  serverTime: ''
};

// Elementos DOM
const el = {
  clinicLogo: document.getElementById('clinicLogo'),
  clinicName: document.getElementById('clinicName'),
  locationSection: document.getElementById('locationSection'),
  clinicMapFrame: document.getElementById('clinicMapFrame'),
  clinicAddress: document.getElementById('clinicAddress'),
  clinicMap: document.getElementById('clinicMap'),
  servicesContainer: document.getElementById('servicesContainer'),
  dateInput: document.getElementById('dateInput'),
  dateFeedback: document.getElementById('dateFeedback'),
  slotsContainer: document.getElementById('slotsContainer'),
  bookingForm: document.getElementById('bookingForm'),
  bookingFlow: document.getElementById('bookingFlow'),
  successView: document.getElementById('successView'),
  successSummary: document.getElementById('successSummary'),
  whatsappFallbackBtn: document.getElementById('whatsappFallbackBtn'),
  newBookingBtn: document.getElementById('newBookingBtn'),
  formError: document.getElementById('formError'),
  submitBtn: document.getElementById('submitBtn')
};

function addDaysToDateStr(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

function getDayOfWeekFromDateStr(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
}

function timeToMinutes(hhmm) {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(totalMin) {
  const h = String(Math.floor(totalMin / 60)).padStart(2, '0');
  const m = String(totalMin % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function getClosedReason(dateStr) {
  const mmdd = dateStr.slice(5);
  return state.closedDays.find(d => d.fecha === dateStr || d.fecha === mmdd)?.motivo || null;
}

function showDateAlert(msg, type = 'warn') {
  el.dateFeedback.textContent = msg;
  el.dateFeedback.className = `alert ${type}`;
}

function clearDateAlert() {
  el.dateFeedback.className = 'hidden';
  el.dateFeedback.textContent = '';
}

function showFormError(msg) {
  el.formError.textContent = msg;
  el.formError.classList.remove('hidden');
}

function clearFormError() {
  el.formError.classList.add('hidden');
  el.formError.textContent = '';
}

function extractMapQueryFromUrl(rawUrl) {
  if (!rawUrl) return '';
  const url = String(rawUrl).trim();

  const atCoords = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atCoords) return `${atCoords[1]},${atCoords[2]}`;

  try {
    const parsed = new URL(url);
    const q = parsed.searchParams.get('q') || parsed.searchParams.get('query');
    if (q) return q;
  } catch (_) {}

  const placeMatch = url.match(/\/maps\/place\/([^/?]+)/);
  if (placeMatch) return decodeURIComponent(placeMatch[1].replace(/\+/g, ' '));

  return '';
}

function buildEmbedMapUrl(config) {
  const mapQuery = extractMapQueryFromUrl(config.map_url);
  const query = (mapQuery || config.address || config.clinic_name || '').trim();
  if (!query) return '';
  return `https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;
}

async function loadConfig() {
  try {
    const res = await fetch(`${APPS_SCRIPT_URL}?action=config`);
    const data = await res.json();
    if (!data.ok) throw new Error('No se pudo leer la configuración');

    state.config = { ...state.config, ...data.config };
    state.services = data.services || [];
    state.hours = data.hours || [];
    state.closedDays = data.closedDays || [];
    state.busySlots = data.busySlots || [];
    state.serverDate = data.serverDate;
    state.serverTime = data.serverTime || '00:00';

    renderHeader();
    renderServices();
    setupDateInput();
  } catch (err) {
    el.clinicName.textContent = 'Error de conexión';
    el.servicesContainer.innerHTML = `<p class="alert error">Verifica que APPS_SCRIPT_URL sea correcta y esté publicada como "Cualquier usuario".</p>`;
  }
}

function renderHeader() {
  const name = state.config.clinic_name || 'Clínica Dental';
  document.title = `${name} — Agenda tu cita`;
  el.clinicName.textContent = name;
  el.clinicLogo.textContent = name.trim().charAt(0).toUpperCase();

  const address = (state.config.address || '').trim();
  const mapUrl = (state.config.map_url || '').trim();
  const embedUrl = buildEmbedMapUrl(state.config);

  if (address || mapUrl) {
    el.clinicAddress.textContent = address;
    if (mapUrl) {
      el.clinicMap.href = mapUrl;
      el.clinicMap.classList.remove('hidden');
    } else {
      el.clinicMap.classList.add('hidden');
    }
    if (embedUrl) {
      el.clinicMapFrame.src = embedUrl;
    }
    el.locationSection.classList.remove('hidden');
  }
}

function renderServices() {
  if (!state.services.length) {
    el.servicesContainer.innerHTML = '<p class="hint">No hay servicios activos.</p>';
    return;
  }

  el.servicesContainer.innerHTML = '';
  state.services.forEach((svc, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'service-card' + (idx === 0 ? ' selected' : '');
    const instrHtml = svc.instrucciones
      ? `<p class="hint" style="margin:8px 0 0; font-size:12px;">💡 ${svc.instrucciones}</p>`
      : '';
    btn.innerHTML = `
      <div class="service-name">${svc.nombre}</div>
      <div class="service-desc">${svc.descripcion}</div>
      <div class="service-footer">
        <span>${svc.duracion_min} min</span>
        <span>${svc.precio}</span>
      </div>
      ${instrHtml}
    `;
    btn.addEventListener('click', () => {
      document.querySelectorAll('.service-card').forEach(c => c.classList.remove('selected'));
      btn.classList.add('selected');
      state.selectedService = svc;
      if (state.selectedDate) renderSlots(state.selectedDate);
    });
    el.servicesContainer.appendChild(btn);
  });

  state.selectedService = state.services[0];
}

function setupDateInput() {
  const today = state.serverDate || new Date().toISOString().slice(0, 10);
  const maxDays = Number(state.config.max_days_ahead) || 45;
  el.dateInput.min = today;
  el.dateInput.max = addDaysToDateStr(today, maxDays);

  el.dateInput.addEventListener('change', () => {
    state.selectedDate = el.dateInput.value;
    state.selectedTime = '';
    if (!state.selectedDate) {
      el.slotsContainer.innerHTML = '<p class="hint">Selecciona una fecha.</p>';
      clearDateAlert();
      return;
    }
    renderSlots(state.selectedDate);
  });
}

function isSlotBusy(dateStr, startMin, durationMin, bufferMin) {
  const slotEnd = startMin + durationMin + bufferMin;
  return state.busySlots.some(slot => {
    if (slot.date !== dateStr) return false;
    const busyStart = timeToMinutes(slot.time);
    const busyEnd = busyStart + slot.duration_min + bufferMin;
    return startMin < busyEnd && slotEnd > busyStart;
  });
}

function renderSlots(dateStr) {
  clearDateAlert();
  el.slotsContainer.innerHTML = '';

  const closedReason = getClosedReason(dateStr);
  if (closedReason) {
    showDateAlert(`Día no disponible: ${closedReason}. Por favor elige otra fecha.`);
    return;
  }

  const dow = getDayOfWeekFromDateStr(dateStr);
  const schedule = state.hours.find(h => h.dia_semana === dow);
  if (!schedule || !schedule.activo || !schedule.hora_inicio || !schedule.hora_fin) {
    showDateAlert('La clínica no abre este día. Por favor selecciona otro día.');
    return;
  }

  const startMin = timeToMinutes(schedule.hora_inicio);
  const endMin = timeToMinutes(schedule.hora_fin);
  const breakStart = timeToMinutes(schedule.pausa_inicio);
  const breakEnd = timeToMinutes(schedule.pausa_fin);
  const interval = Number(state.config.slot_interval_min) || 30;
  const bufferMin = Number(state.config.buffer_min) || 0;
  const minNoticeHours = Number(state.config.min_notice_hours) || 0;
  const duration = state.selectedService ? state.selectedService.duracion_min : 30;

  const isToday = dateStr === state.serverDate;
  const minAllowedToday = isToday ? timeToMinutes(state.serverTime) + minNoticeHours * 60 : -1;

  let count = 0;
  for (let t = startMin; t + duration <= endMin; t += interval) {
    // 1. Anticipación mínima si es hoy
    if (isToday && t < minAllowedToday) continue;

    // 2. Pausa / horario de comida
    if (breakStart !== null && breakEnd !== null) {
      const slotEnd = t + duration;
      if (t < breakEnd && slotEnd > breakStart) continue;
    }

    // 3. Bloque ya ocupado + buffer de limpieza
    if (isSlotBusy(dateStr, t, duration, bufferMin)) continue;

    const hhmm = minutesToTime(t);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'slot-btn';
    btn.textContent = hhmm;
    btn.addEventListener('click', () => {
      document.querySelectorAll('.slot-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.selectedTime = hhmm;
    });
    el.slotsContainer.appendChild(btn);
    count++;
  }

  if (count === 0) {
    showDateAlert('No hay horarios disponibles para este servicio en la fecha elegida.');
  }
}

el.bookingForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearFormError();

  const patientName = document.getElementById('patientName').value.trim();
  const patientPhone = document.getElementById('patientPhone').value.replace(/\D/g, '');
  const notes = document.getElementById('notes').value.trim();

  if (!state.selectedService) return showFormError('Selecciona un servicio.');
  if (!state.selectedDate) return showFormError('Selecciona una fecha disponible.');
  if (!state.selectedTime) return showFormError('Selecciona un horario.');
  if (!patientName || patientPhone.length < 10) return showFormError('Ingresa tu nombre y un teléfono válido de 10 dígitos.');

  el.submitBtn.disabled = true;
  el.submitBtn.textContent = 'Registrando solicitud...';

  try {
    const res = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        patient_name: patientName,
        patient_phone: patientPhone,
        service: state.selectedService.nombre,
        date: state.selectedDate,
        time: state.selectedTime,
        notes
      })
    });

    const data = await res.json();
    if (!data.ok) {
      throw new Error(data.error || 'No se pudo registrar la cita.');
    }

    // Agregar el bloque recién reservado al estado local
    state.busySlots.push({
      date: state.selectedDate,
      time: state.selectedTime,
      duration_min: state.selectedService.duracion_min
    });

    const prepLine = state.selectedService.instrucciones
      ? `• Preparación: ${state.selectedService.instrucciones}\n`
      : '';

    const msg =
      `Hola, me gustaría solicitar una cita en ${state.config.clinic_name}:\n\n` +
      `• Servicio: ${state.selectedService.nombre}\n` +
      `• Fecha: ${state.selectedDate}\n` +
      `• Hora: ${state.selectedTime}\n` +
      `• Nombre: ${patientName}\n` +
      (notes ? `• Notas: ${notes}\n` : '') +
      prepLine +
      `• Folio: ${data.id}\n\n` +
      `Quedo al pendiente de su confirmación. ¡Gracias!`;

    const clinicPhone = String(state.config.clinic_phone || '').replace(/\D/g, '');
    const waUrl = `https://wa.me/${clinicPhone}?text=${encodeURIComponent(msg)}`;

    el.successSummary.innerHTML =
      `Tu solicitud (<strong>${data.id}</strong>) para <strong>${state.selectedService.nombre}</strong> ` +
      `el <strong>${state.selectedDate}</strong> a las <strong>${state.selectedTime}</strong> fue guardada. ` +
      `La clínica te confirmará por WhatsApp.` +
      (state.selectedService.instrucciones
        ? `<br><br><strong>Indicaciones previas:</strong> ${state.selectedService.instrucciones}`
        : '');
    el.whatsappFallbackBtn.href = waUrl;
    el.bookingFlow.classList.add('hidden');
    el.successView.classList.remove('hidden');

    window.open(waUrl, '_blank', 'noopener');
  } catch (err) {
    showFormError(err.message);
  } finally {
    el.submitBtn.disabled = false;
    el.submitBtn.textContent = 'Solicitar cita por WhatsApp';
  }
});

el.newBookingBtn.addEventListener('click', () => {
  el.bookingForm.reset();
  state.selectedTime = '';
  el.successView.classList.add('hidden');
  el.bookingFlow.classList.remove('hidden');
  if (state.selectedDate) renderSlots(state.selectedDate);
});

loadConfig();
