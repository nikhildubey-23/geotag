from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from datetime import datetime, timezone
from backend.extensions import db
from backend.models import Location, Geofence, User, Attendance
from backend.telegram_bot import send_telegram_alert
from math import radians, sin, cos, sqrt, atan2
import json

locations_bp = Blueprint('locations', __name__)

def haversine(lat1, lng1, lat2, lng2):
    R = 6371000
    phi1, phi2 = radians(lat1), radians(lat2)
    dphi = radians(lat2 - lat1)
    dlambda = radians(lng2 - lng1)
    a = sin(dphi/2)**2 + cos(phi1)*cos(phi2)*sin(dlambda/2)**2
    return R * 2 * atan2(sqrt(a), sqrt(1-a))

@locations_bp.route('/ping', methods=['POST'])
@jwt_required()
def ping():
    user_id = get_jwt_identity()
    data = request.get_json()
    location = Location(
        user_id=user_id,
        lat=data['lat'],
        lng=data['lng'],
        accuracy=data.get('accuracy'),
        speed=data.get('speed')
    )
    db.session.add(location)
    db.session.commit()

    alerts = []
    geofences = Geofence.query.filter_by(assigned_to=user_id).all()
    for gf in geofences:
        dist = haversine(data['lat'], data['lng'], gf.center_lat, gf.center_lng)
        if dist > gf.radius_meters:
            alerts.append({
                'geofence_id': gf.id,
                'name': gf.name,
                'message': f"Crossed geofence '{gf.name}' ({dist:.0f}m from center)"
            })

    if alerts:
        send_telegram_alert(user_id, f"⚠️ <b>Geofence Alert</b>\n{', '.join(a['message'] for a in alerts)}")

    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    for gf in geofences:
        dist = haversine(data['lat'], data['lng'], gf.center_lat, gf.center_lng)
        if dist <= gf.radius_meters:
            existing = Attendance.query.filter(
                Attendance.user_id == user_id,
                Attendance.type == 'check-in',
                Attendance.timestamp >= today_start
            ).first()
            if not existing:
                att = Attendance(user_id=user_id, type='check-in', lat=data['lat'], lng=data['lng'],
                                 geofence_id=gf.id, status='inside')
                db.session.add(att)
                db.session.commit()

    return jsonify({'status': 'ok', 'alerts': alerts})

@locations_bp.route('/latest', methods=['GET'])
@jwt_required()
def get_latest():
    user_id = get_jwt_identity()
    users = User.query.filter(User.role == 'marketing').all()
    if User.query.get(user_id).role == 'marketing':
        users = [User.query.get(user_id)]

    result = []
    for u in users:
        loc = Location.query.filter_by(user_id=u.id).order_by(Location.timestamp.desc()).first()
        if loc:
            result.append({
                'user_id': u.id,
                'name': u.name,
                'lat': loc.lat,
                'lng': loc.lng,
                'accuracy': loc.accuracy,
                'speed': loc.speed,
                'timestamp': loc.timestamp.isoformat()
            })
    return jsonify(result)

@locations_bp.route('/history/<user_id>', methods=['GET'])
@jwt_required()
def get_history(user_id):
    from_str = request.args.get('from')
    to_str = request.args.get('to')

    query = Location.query.filter_by(user_id=user_id)
    if from_str:
        query = query.filter(Location.timestamp >= datetime.fromisoformat(from_str))
    if to_str:
        query = query.filter(Location.timestamp <= datetime.fromisoformat(to_str))

    locations = query.order_by(Location.timestamp.asc()).all()
    return jsonify([{
        'lat': l.lat, 'lng': l.lng,
        'accuracy': l.accuracy, 'speed': l.speed,
        'timestamp': l.timestamp.isoformat()
    } for l in locations])
