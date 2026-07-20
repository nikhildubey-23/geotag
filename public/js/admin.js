const API = '/api';
let map, markers = {}, circles = {};
let selectedUserId = null;
let pollingInterval = null;

function getToken() {
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('role');
    if (!token || role !== 'admin') { localStorage.clear(); window.location.href = 'login.html'; }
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
    localStorage.clear();
    window.location.href = 'login.html';
}

function initMap() {
    map = L.map('map').setView([20.5937, 78.9629], 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
}

function updateMarker(userId, name, lat, lng, accuracy) {
    if (markers[userId]) {
        markers[userId].setLatLng([lat, lng]);
    } else {
        const color = userId === selectedUserId ? '#e94560' : '#4caf50';
        markers[userId] = L.circleMarker([lat, lng], {
            radius: 8, fillColor: color, color: '#fff',
            weight: 2, opacity: 1, fillOpacity: 0.8
        }).addTo(map).bindPopup(`<b>${name}</b>`);
    }
    if (circles[userId]) {
        circles[userId].setLatLng([lat, lng]);
    }
    if (accuracy && accuracy < 100) {
        if (!circles[userId]) {
            circles[userId] = L.circle([lat, lng], {
                radius: accuracy, color: '#e94560', fillOpacity: 0.1, weight: 1
            }).addTo(map);
        } else {
            circles[userId].setRadius(accuracy);
        }
    }
}

function renderPersonList(persons) {
    const container = document.getElementById('personList');
    container.innerHTML = persons.map(p => `
        <div class="person-card ${selectedUserId === p.user_id ? 'active' : ''}" onclick="selectPerson('${p.user_id}')">
            <div style="display:flex;justify-content:space-between;align-items:center;">
                <h4>${p.name}</h4>
                <span class="status-dot ${p.speed > 0 ? 'online' : 'stopped'}"></span>
            </div>
            <p>${p.lat ? p.lat.toFixed(4) + ', ' + p.lng.toFixed(4) : 'No location'}</p>
            <p style="font-size:11px;color:#666;">${p.timestamp ? new Date(p.timestamp).toLocaleTimeString() : ''}</p>
        </div>
    `).join('');
}

async function fetchLocations() {
    const data = await apiCall(`${API}/location/latest`);
    if (Array.isArray(data)) {
        data.forEach(p => {
            if (p.lat && p.lng) updateMarker(p.user_id, p.name, p.lat, p.lng, p.accuracy);
        });
        renderPersonList(data);
        if (data.length > 0 && !selectedUserId) {
            selectPerson(data[0].user_id);
        }
    }
}

async function selectPerson(userId) {
    selectedUserId = userId;
    const data = await apiCall(`${API}/location/latest`);
    const person = data.find(p => p.user_id === userId);
    if (person && person.lat) {
        map.setView([person.lat, person.lng], 14);
        Object.keys(markers).forEach(k => {
            if (markers[k]) markers[k].setStyle({
                fillColor: k === userId ? '#e94560' : '#4caf50'
            });
        });
    }
    loadStops(userId);
    loadVehicleInfo(userId);
}

async function loadStops(userId) {
    const today = new Date().toISOString().split('T')[0];
    const data = await apiCall(`${API}/stops/list/${userId}?date=${today}`);
    const container = document.getElementById('stopsList');
    if (!data.length) {
        container.innerHTML = '<p style="color:#8899aa;font-size:13px;">No stops today</p>';
        return;
    }
    container.innerHTML = '<h3>Today\'s Stops</h3>' + data.map(s => `
        <div class="stop-item">
            <div class="stop-time">${new Date(s.started_at).toLocaleTimeString()} ${s.ended_at ? '- ' + new Date(s.ended_at).toLocaleTimeString() : '(ongoing)'}</div>
            <div style="font-size:12px;color:#8899aa;">${s.lat.toFixed(4)}, ${s.lng.toFixed(4)}</div>
            ${s.duration_minutes ? '<div style="font-size:12px;">⏱ ' + Math.round(s.duration_minutes) + ' min</div>' : ''}
            <div class="stop-reason">${s.tag_reason || 'Not tagged yet'}</div>
        </div>
    `).join('');
}

async function loadVehicleInfo(userId) {
    const container = document.getElementById('personDetails');
    const v = await apiCall(`${API}/vehicles/${userId}`);
    if (!v) {
        container.innerHTML = '<p style="color:#8899aa;font-size:13px;">No vehicle registered</p>';
        return;
    }
    container.innerHTML = `
        <div class="form-card">
            <h4>Vehicle</h4>
            <p><strong>Number:</strong> ${v.number}</p>
            <p><strong>Model:</strong> ${v.model}</p>
            <p><strong>Mileage:</strong> ${v.mileage_kmpl} kmpl</p>
        </div>
    `;
}

async function loadGeofences() {
    const data = await apiCall(`${API}/geofences`);
    const container = document.getElementById('geofenceList');
    
    container.innerHTML = '<h4 style="margin-top:10px;">Saved Areas</h4>';
    if (!data.length) {
        container.innerHTML += '<p style="color:#8899aa;font-size:13px;">No geofences defined</p>';
        return;
    }
    data.forEach(gf => {
        if (circles['gf_' + gf.id]) {
            map.removeLayer(circles['gf_' + gf.id]);
        }
        circles['gf_' + gf.id] = L.circle([gf.center_lat, gf.center_lng], {
            radius: gf.radius_meters, color: '#ff9800', fillOpacity: 0.1, weight: 2
        }).addTo(map).bindPopup(`<b>${gf.name}</b>`);
        
        container.innerHTML += `
            <div class="geofence-item">
                <div class="gf-info">
                    <h5>${gf.name}</h5>
                    <p>${gf.center_lat}, ${gf.center_lng} | ${gf.radius_meters}m</p>
                </div>
                <button onclick="deleteGeofence('${gf.id}')" class="btn btn-danger" style="width:auto;padding:4px 12px;font-size:12px;">Delete</button>
            </div>
        `;
    });
}

async function createGeofence() {
    const name = document.getElementById('gfName').value;
    const lat = parseFloat(document.getElementById('gfLat').value);
    const lng = parseFloat(document.getElementById('gfLng').value);
    const radius = parseFloat(document.getElementById('gfRadius').value);
    const assigned_to = document.getElementById('gfAssign').value;
    
    if (!name || !lat || !lng || !radius) return alert('Fill all fields');
    
    await apiCall(`${API}/geofences`, {
        method: 'POST',
        body: JSON.stringify({name, center_lat: lat, center_lng: lng, radius_meters: radius, assigned_to})
    });
    loadGeofences();
}

async function deleteGeofence(id) {
    if (!confirm('Delete this geofence?')) return;
    await apiCall(`${API}/geofences/${id}`, {method: 'DELETE'});
    if (circles['gf_' + id]) {
        map.removeLayer(circles['gf_' + id]);
        delete circles['gf_' + id];
    }
    loadGeofences();
}

async function loadMarketingOptions() {
    const data = await apiCall(`${API}/trips/marketing-list`);
    const selects = ['gfAssign', 'reportPerson'];
    selects.forEach(id => {
        const sel = document.getElementById(id);
        if (!sel) return;
        sel.innerHTML = '<option value="">Select person</option>';
        data.forEach(u => {
            sel.innerHTML += `<option value="${u.id}">${u.name}</option>`;
        });
    });
}

async function calculateTrip() {
    const userId = document.getElementById('reportPerson').value;
    const from = document.getElementById('reportFrom').value;
    const to = document.getElementById('reportTo').value;
    const price = document.getElementById('petrolPrice').value;
    
    if (!userId || !from || !to) return alert('Fill all fields');
    
    const data = await apiCall(`${API}/trips/calculate?user_id=${userId}&from=${from}T00:00:00&to=${to}T23:59:59&petrol_price=${price}`);
    
    document.getElementById('tripResult').innerHTML = `
        <div class="form-card">
            <h4>Trip Summary</h4>
            <p><strong>Vehicle:</strong> ${data.vehicle_number || 'N/A'}</p>
            <p><strong>Distance:</strong> ${data.total_km} km</p>
            <p><strong>Mileage:</strong> ${data.mileage_kmpl} kmpl</p>
            <p><strong>Petrol Cost:</strong> ₹${data.petrol_cost}</p>
        </div>
    `;
    
    const history = await apiCall(`${API}/trips/history?user_id=${userId}`);
    const histContainer = document.getElementById('tripHistory');
    histContainer.innerHTML = '<h4>Trip History</h4>' + (history.length ? history.map(h => `
        <div class="stop-item">
            <div><strong>${h.date}</strong></div>
            <div>${h.total_km} km | ₹${h.petrol_cost}</div>
        </div>
    `).join('') : '<p style="color:#8899aa;">No history</p>');
}

document.addEventListener('DOMContentLoaded', () => {
    initMap();
    
    document.querySelectorAll('.tab-nav button').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-nav button').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
        });
    });
    
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    document.getElementById('adminName').textContent = user.name || '';
    
    loadMarketingOptions();
    loadGeofences();
    fetchLocations();
    pollingInterval = setInterval(fetchLocations, 15000);
});
