const API = '/api';
let map, marker, accuracyCircle;
let watchId = null;
let lastLat = null, lastLng = null;
let stillSince = null;
let currentStopId = null;
let geofenceAlerts = [];
const STOP_TIMEOUT = 5 * 60 * 1000;

function getToken() {
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('role');
    if (!token || role !== 'marketing') { localStorage.clear(); window.location.href = 'login.html'; }
    return token;
}

async function apiCall(url, options = {}) {
    const token = getToken();
    const res = await fetch(url, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            ...options.headers
        }
    });
    if (res.status === 401) { localStorage.clear(); window.location.href = 'login.html'; }
    return res.json();
}

function logout() {
    if (watchId) navigator.geolocation.clearWatch(watchId);
    localStorage.clear();
    window.location.href = 'login.html';
}

function initMap(lat, lng) {
    map = L.map('map').setView([lat, lng], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    
    marker = L.circleMarker([lat, lng], {
        radius: 10, fillColor: '#e94560', color: '#fff',
        weight: 2, opacity: 1, fillOpacity: 0.8
    }).addTo(map).bindPopup('You are here');
    
    accuracyCircle = L.circle([lat, lng], {
        radius: 50, color: '#e94560', fillOpacity: 0.1, weight: 1
    }).addTo(map);
}

function updatePosition(lat, lng, accuracy, speed) {
    document.getElementById('currentCoords').textContent = 
        `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    document.getElementById('currentAccuracy').textContent = 
        `Accuracy: ${accuracy ? Math.round(accuracy) + 'm' : 'N/A'}`;
    document.getElementById('currentSpeed').textContent = 
        `Speed: ${speed != null ? (speed * 3.6).toFixed(1) + ' km/h' : 'N/A'}`;

    if (!map) {
        initMap(lat, lng);
    } else {
        marker.setLatLng([lat, lng]);
        accuracyCircle.setLatLng([lat, lng]);
        if (accuracy) accuracyCircle.setRadius(accuracy);
        map.setView([lat, lng], map.getZoom());
    }
    
    if (lastLat !== null && lastLng !== null) {
        const dist = Math.sqrt(Math.pow(lat - lastLat, 2) + Math.pow(lng - lastLng, 2));
        if (dist < 0.0001 && (!speed || speed < 0.5)) {
            if (!stillSince) stillSince = Date.now();
            if (Date.now() - stillSince > STOP_TIMEOUT && !currentStopId) {
                showStopPopup(lat, lng);
            }
        } else {
            stillSince = null;
            if (currentStopId) {
                endStop(currentStopId);
                currentStopId = null;
            }
        }
    }
    lastLat = lat;
    lastLng = lng;
    
    sendLocation(lat, lng, accuracy, speed);
}

async function sendLocation(lat, lng, accuracy, speed) {
    try {
        const data = await apiCall(`${API}/location/ping`, {
            method: 'POST',
            body: JSON.stringify({lat, lng, accuracy, speed})
        });
        if (data.alerts && data.alerts.length > 0) {
            geofenceAlerts = data.alerts;
            data.alerts.forEach(a => {
                if (Notification.permission === 'granted') {
                    new Notification('⚠️ Geofence Alert', {body: a.message});
                }
                alert('⚠️ ' + a.message);
            });
        }
    } catch (e) {
        console.error('Failed to send location');
    }
}

function toggleLeadNameField() {
    const reason = document.getElementById('stopReason').value;
    document.getElementById('leadNameField').style.display = reason === 'Customer Visit' ? 'block' : 'none';
}

function showStopPopup(lat, lng) {
    if (document.getElementById('stopPopup').style.display === 'block') return;
    
    const oldPhoto = document.getElementById('stopPhotoWrapper');
    if (oldPhoto) oldPhoto.remove();
    window.stopPhotoData = null;
    window.stopPhotoMime = null;
    
    const cameraHTML = '<div id="stopPhotoWrapper" style="margin-bottom:15px;">' +
        '<label style="display:block;margin-bottom:8px;color:#aabbcc;font-size:14px;">📸 Take Photo</label>' +
        '<input type="file" id="stopPhoto" accept="image/*" capture="environment" style="width:100%;padding:8px;background:#0f3460;border:1px solid #2a2a4e;border-radius:6px;color:#e0e0e0;">' +
        '<div id="photoPreview" style="margin-top:8px;display:none;"></div></div>';
    
    const select = document.getElementById('stopReason');
    select.insertAdjacentHTML('beforebegin', cameraHTML);
    
    document.getElementById('stopPhoto').addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(ev) {
                const preview = document.getElementById('photoPreview');
                preview.innerHTML = '<img src="' + ev.target.result + '" style="max-width:100%;max-height:150px;border-radius:8px;">';
                preview.style.display = 'block';
                window.stopPhotoData = ev.target.result.split(',')[1];
                window.stopPhotoMime = file.type;
            };
            reader.readAsDataURL(file);
        }
    });
    
    document.getElementById('stopPopup').style.display = 'flex';
}

async function confirmStop() {
    const reason = document.getElementById('stopReason').value;
    const leadName = document.getElementById('leadNameInput').value.trim();
    const lat = lastLat;
    const lng = lastLng;
    
    const body = {lat, lng, lead_name: reason === 'Customer Visit' ? leadName : null};
    if (window.stopPhotoData) {
        body.photo_base64 = window.stopPhotoData;
        body.photo_mime = window.stopPhotoMime;
    }
    
    const data = await apiCall(`${API}/stops/start`, {
        method: 'POST',
        body: JSON.stringify(body)
    });
    currentStopId = data.id;
    document.getElementById('stopPopup').style.display = 'none';
    document.getElementById('leadNameInput').value = '';
    document.getElementById('leadNameField').style.display = 'none';
    const wrapper = document.getElementById('stopPhotoWrapper');
    if (wrapper) wrapper.remove();
    window.stopPhotoData = null;
    window.stopPhotoMime = null;
    loadTodayStops();
}

function dismissStop() {
    document.getElementById('stopPopup').style.display = 'none';
    document.getElementById('leadNameInput').value = '';
    document.getElementById('leadNameField').style.display = 'none';
    stillSince = null;
    const wrapper = document.getElementById('stopPhotoWrapper');
    if (wrapper) wrapper.remove();
    window.stopPhotoData = null;
    window.stopPhotoMime = null;
}

async function endStop(stopId) {
    const leadName = document.getElementById('leadNameInput').value.trim();
    const reason = document.getElementById('stopReason').value;
    await apiCall(`${API}/stops/end/${stopId}`, {
        method: 'PUT',
        body: JSON.stringify({
            tag_reason: reason || 'Auto-ended',
            lead_name: reason === 'Customer Visit' ? leadName : null
        })
    });
    loadTodayStops();
}

async function loadTodayStops() {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const today = new Date().toISOString().split('T')[0];
    const data = await apiCall(`${API}/stops/list/${user.id}?date=${today}`);
    const container = document.getElementById('stopsLog');
    if (!data.length) {
        container.innerHTML = '<p style="color:#8899aa;font-size:13px;">No stops today</p>';
        return;
    }
    container.innerHTML = data.map(s => `
        <div class="stop-item">
            <div class="stop-time">${new Date(s.started_at).toLocaleTimeString()} ${s.ended_at ? '- ' + new Date(s.ended_at).toLocaleTimeString() : ''}</div>
            <div style="font-size:12px;color:#8899aa;">${s.lat.toFixed(4)}, ${s.lng.toFixed(4)}</div>
            ${s.duration_minutes ? '<span style="font-size:12px;">⏱ ' + Math.round(s.duration_minutes) + ' min</span>' : ''}
            ${s.lead_name ? '<div style="font-size:13px;color:#ff9800;margin-top:2px;">👤 ' + s.lead_name + '</div>' : ''}
            <div class="stop-reason">${s.tag_reason || 'Not tagged'}</div>
        </div>
    `).join('');
}

async function saveVehicle() {
    const number = document.getElementById('vNumber').value;
    const model = document.getElementById('vModel').value;
    const mileage = parseFloat(document.getElementById('vMileage').value);
    if (!number || !model || !mileage) return alert('Fill all fields');
    
    await apiCall(`${API}/vehicles`, {
        method: 'POST',
        body: JSON.stringify({number, model, mileage_kmpl: mileage})
    });
    document.getElementById('vNumber').value = '';
    document.getElementById('vModel').value = '';
    document.getElementById('vMileage').value = '';
    loadVehicleList();
}

async function loadVehicle() {
    const data = await apiCall(`${API}/vehicles/my`);
    if (data) {
        document.getElementById('vNumber').value = data.number || '';
        document.getElementById('vModel').value = data.model || '';
        document.getElementById('vMileage').value = data.mileage_kmpl || '';
    }
}

async function loadVehicleList() {
    const data = await apiCall(`${API}/vehicles/list`);
    const container = document.getElementById('vehicleList');
    if (!data || !data.length) {
        container.innerHTML = '<p style="color:#8899aa;font-size:13px;">No vehicles registered</p>';
        return;
    }
    container.innerHTML = data.map(v => `
        <div class="person-card" style="padding:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
                <div>
                    <strong>${v.number}</strong> - ${v.model}
                    <p style="font-size:12px;color:#8899aa;">${v.mileage_kmpl} kmpl</p>
                </div>
                <button onclick="deleteVehicle('${v.id}')" class="btn btn-danger" style="width:auto;padding:4px 10px;font-size:11px;">Delete</button>
            </div>
        </div>
    `).join('');
}

async function deleteVehicle(id) {
    if (!confirm('Delete this vehicle?')) return;
    await apiCall(`${API}/vehicles/${id}`, {method: 'DELETE'});
    loadVehicleList();
}

async function checkIn() {
    if (!lastLat || !lastLng) return alert('GPS not ready');
    const data = await apiCall(`${API}/attendance/checkin`, {
        method: 'POST',
        body: JSON.stringify({lat: lastLat, lng: lastLng})
    });
    document.getElementById('attendanceStatus').innerHTML = `
        <div class="form-card" style="padding:10px;text-align:center;">
            <p style="color:${data.status === 'inside' ? '#4caf50' : '#ff9800'};font-size:14px;">
                ✅ ${data.message}
            </p>
        </div>
    `;
}

async function checkOut() {
    if (!lastLat || !lastLng) return alert('GPS not ready');
    const data = await apiCall(`${API}/attendance/checkout`, {
        method: 'POST',
        body: JSON.stringify({lat: lastLat, lng: lastLng})
    });
    document.getElementById('attendanceStatus').innerHTML = `
        <div class="form-card" style="padding:10px;text-align:center;">
            <p style="color:${data.status === 'inside' ? '#4caf50' : '#ff9800'};font-size:14px;">
                👋 ${data.message}
            </p>
        </div>
    `;
}

async function loadGeofences() {
    const data = await apiCall(`${API}/geofences`);
    if (!map) return;
    data.forEach(gf => {
        L.circle([gf.center_lat, gf.center_lng], {
            radius: gf.radius_meters, color: '#ff9800', fillOpacity: 0.05, weight: 2
        }).addTo(map).bindPopup(`<b>${gf.name}</b><br>Boundary area`);
    });
}

function startTracking() {
    if (!navigator.geolocation) {
        alert('Geolocation not supported');
        return;
    }
    
    watchId = navigator.geolocation.watchPosition(
        (pos) => {
            updatePosition(
                pos.coords.latitude,
                pos.coords.longitude,
                pos.coords.accuracy,
                pos.coords.speed
            );
        },
        (err) => {
            console.error('GPS error:', err.message);
            document.getElementById('trackingStatus').textContent = '⚠️ GPS Error';
            document.getElementById('trackingStatus').style.color = '#e94560';
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
}

async function loadDailySummary() {
    const data = await apiCall(`${API}/trips/daily-summary`);
    const el = document.getElementById('dailySummary');
    if (!el || !data) return;
    el.innerHTML = `
        <div class="stats-row">
            <div class="stat-card"><span class="stat-num">${data.total_stops}</span><span class="stat-label">Stops</span></div>
            <div class="stat-card"><span class="stat-num">${data.leads_visited}</span><span class="stat-label">Leads</span></div>
            <div class="stat-card"><span class="stat-num">${data.total_km}</span><span class="stat-label">KM</span></div>
            <div class="stat-card"><span class="stat-num">₹${data.fuel_cost}</span><span class="stat-label">Fuel</span></div>
        </div>
    `;
}

async function sosAlert() {
    if (!lastLat || !lastLng) return alert('GPS not ready');
    if (!confirm('Send SOS alert to admin?')) return;
    await apiCall(`${API}/alerts/sos`, {
        method: 'POST',
        body: JSON.stringify({lat: lastLat, lng: lastLng, message: 'Need help!'})
    });
    alert('🆘 SOS sent to admin!');
}

document.addEventListener('DOMContentLoaded', () => {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    document.getElementById('userName').textContent = user.name || '';
    
    const savedTheme = localStorage.getItem('geotag_theme');
    if (savedTheme) document.documentElement.setAttribute('data-theme', savedTheme);
    
    loadVehicleList();
    loadTodayStops();
    
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }
    
    startTracking();
    loadGeofences();
    loadDailySummary();
    
    setInterval(loadTodayStops, 30000);
    setInterval(loadDailySummary, 60000);
});
