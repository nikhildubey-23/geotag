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

function showStopPopup(lat, lng) {
    if (document.getElementById('stopPopup').style.display === 'block') return;
    document.getElementById('stopPopup').style.display = 'flex';
}

async function confirmStop() {
    const reason = document.getElementById('stopReason').value;
    const lat = lastLat;
    const lng = lastLng;
    
    const data = await apiCall(`${API}/stops/start`, {
        method: 'POST',
        body: JSON.stringify({lat, lng})
    });
    currentStopId = data.id;
    document.getElementById('stopPopup').style.display = 'none';
    loadTodayStops();
}

function dismissStop() {
    document.getElementById('stopPopup').style.display = 'none';
    stillSince = null;
}

async function endStop(stopId) {
    await apiCall(`${API}/stops/end/${stopId}`, {
        method: 'PUT',
        body: JSON.stringify({tag_reason: document.getElementById('stopReason').value || 'Auto-ended'})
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
    alert('Vehicle saved!');
    loadVehicle();
}

async function loadVehicle() {
    const data = await apiCall(`${API}/vehicles/my`);
    if (data) {
        document.getElementById('vNumber').value = data.number || '';
        document.getElementById('vModel').value = data.model || '';
        document.getElementById('vMileage').value = data.mileage_kmpl || '';
    }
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

document.addEventListener('DOMContentLoaded', () => {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    document.getElementById('userName').textContent = user.name || '';
    
    loadVehicle();
    loadTodayStops();
    
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }
    
    startTracking();
    loadGeofences();
    
    setInterval(loadTodayStops, 30000);
});
