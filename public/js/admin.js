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
    showRouteReplay(userId);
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

let routePolyline = null;
let replayMarker = null;
let replayInterval = null;

async function showRouteReplay(userId) {
    const today = new Date().toISOString().split('T')[0];
    const data = await apiCall(`${API}/location/history/${userId}?from=${today}T00:00:00&to=${today}T23:59:59`);
    
    if (!data || data.length < 2) {
        document.getElementById('replaySection').innerHTML = '<p style="color:#8899aa;font-size:13px;">Not enough location data for replay</p>';
        return;
    }
    
    const container = document.getElementById('replaySection');
    container.innerHTML = `
        <h4>Route Replay</h4>
        <input type="range" id="replaySlider" min="0" max="${data.length - 1}" value="0" style="width:100%;">
        <div style="display:flex;justify-content:space-between;font-size:12px;color:#8899aa;">
            <span id="replayTime">${new Date(data[0].timestamp).toLocaleTimeString()}</span>
            <span id="replayEndTime">${new Date(data[data.length-1].timestamp).toLocaleTimeString()}</span>
        </div>
        <div style="display:flex;gap:5px;margin-top:10px;">
            <button onclick="toggleRouteReplay()" class="btn btn-primary" style="flex:1;padding:6px;font-size:12px;" id="replayBtn">▶ Play</button>
            <button onclick="showFullRoute()" class="btn btn-secondary" style="flex:1;padding:6px;font-size:12px;">Show All</button>
        </div>
    `;
    
    if (routePolyline) map.removeLayer(routePolyline);
    const latlngs = data.map(p => [p.lat, p.lng]);
    routePolyline = L.polyline(latlngs, {color: '#e94560', weight: 3}).addTo(map);
    map.fitBounds(routePolyline.getBounds().pad(0.1));
    
    if (replayMarker) map.removeLayer(replayMarker);
    replayMarker = L.circleMarker(latlngs[0], {radius: 6, fillColor: '#ff9800', color: '#fff', weight: 2, fillOpacity: 1}).addTo(map);
    
    document.getElementById('replaySlider').addEventListener('input', function() {
        const idx = parseInt(this.value);
        replayMarker.setLatLng(latlngs[idx]);
        document.getElementById('replayTime').textContent = new Date(data[idx].timestamp).toLocaleTimeString();
    });
    
    window.replayData = data;
    window.replayLatlngs = latlngs;
}

function toggleRouteReplay() {
    const btn = document.getElementById('replayBtn');
    if (replayInterval) {
        clearInterval(replayInterval);
        replayInterval = null;
        btn.textContent = '▶ Play';
        return;
    }
    btn.textContent = '⏸ Pause';
    const slider = document.getElementById('replaySlider');
    replayInterval = setInterval(() => {
        let val = parseInt(slider.value);
        if (val >= parseInt(slider.max)) {
            clearInterval(replayInterval);
            replayInterval = null;
            document.getElementById('replayBtn').textContent = '▶ Play';
            return;
        }
        slider.value = val + 1;
        slider.dispatchEvent(new Event('input'));
    }, 200);
}

function showFullRoute() {
    if (replayInterval) {
        clearInterval(replayInterval);
        replayInterval = null;
        document.getElementById('replayBtn').textContent = '▶ Play';
    }
    if (window.replayData && window.replayLatlngs) {
        if (routePolyline) map.removeLayer(routePolyline);
        routePolyline = L.polyline(window.replayLatlngs, {color: '#e94560', weight: 3}).addTo(map);
        map.fitBounds(routePolyline.getBounds().pad(0.1));
    }
}

function downloadPdfReport() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const resultEl = document.getElementById('tripResult');
    const reportPerson = document.getElementById('reportPerson');
    const selectedName = reportPerson.options[reportPerson.selectedIndex]?.text || 'N/A';
    
    doc.setFontSize(18);
    doc.setTextColor(233, 69, 96);
    doc.text('GeoTag - Trip Report', 20, 30);
    
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.text(`Person: ${selectedName}`, 20, 50);
    doc.text(`From: ${document.getElementById('reportFrom').value}`, 20, 60);
    doc.text(`To: ${document.getElementById('reportTo').value}`, 20, 70);
    doc.text(`Generated by: ${user.name || 'Admin'}`, 20, 80);
    
    const resultText = resultEl.textContent || '';
    if (resultText) {
        doc.text('--- Trip Summary ---', 20, 100);
        const lines = resultText.split('\n').filter(l => l.trim());
        lines.forEach((line, i) => {
            doc.text(line.replace(/<[^>]*>/g, ''), 20, 110 + i * 10);
        });
    }
    
    doc.save('geotag-report.pdf');
}

async function createMarketingUser() {
    const name = document.getElementById('newUserName').value;
    const email = document.getElementById('newUserEmail').value;
    const password = document.getElementById('newUserPassword').value;
    
    if (!name || !email || !password) return alert('Fill all fields');
    
    const data = await apiCall(`${API}/admin/create-user`, {
        method: 'POST',
        body: JSON.stringify({name, email, password})
    });
    
    if (data.error) return alert(data.error);
    alert(`User created: ${email}`);
    document.getElementById('newUserName').value = '';
    document.getElementById('newUserEmail').value = '';
    document.getElementById('newUserPassword').value = '';
    loadMarketingOptions();
}

async function showOptimizedRoute(userId) {
    const today = new Date().toISOString().split('T')[0];
    const data = await apiCall(`${API}/location/history/${userId}?from=${today}T00:00:00&to=${today}T23:59:59`);
    
    if (!data || data.length < 2) return alert('Not enough data');
    
    const stops = await apiCall(`${API}/stops/list/${userId}?date=${today}`);
    const waypoints = stops.filter(s => s.lat && s.lng).map(s => `${s.lng},${s.lat}`);
    
    if (waypoints.length < 2) return alert('Need at least 2 stops for route optimization');
    
    const coords = waypoints.join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;
    
    try {
        const res = await fetch(url);
        const routeData = await res.json();
        
        if (routeData.code !== 'Ok') return alert('Route optimization failed');
        
        const route = routeData.routes[0];
        const coordinates = route.geometry.coordinates.map(c => [c[1], c[0]]);
        
        if (window.optimizedPolyline) map.removeLayer(window.optimizedPolyline);
        window.optimizedPolyline = L.polyline(coordinates, {
            color: '#4caf50', weight: 4, opacity: 0.8
        }).addTo(map);
        map.fitBounds(window.optimizedPolyline.getBounds().pad(0.1));
        
        document.getElementById('optimizedRouteInfo').innerHTML = `
            <div class="form-card">
                <h4>Optimized Route</h4>
                <p>Distance: ${(route.distance / 1000).toFixed(1)} km</p>
                <p>Duration: ${Math.round(route.duration / 60)} min</p>
                <p style="font-size:12px;color:#8899aa;">Green line shows optimized path</p>
            </div>
        `;
    } catch (e) {
        alert('Failed to optimize route');
    }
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
