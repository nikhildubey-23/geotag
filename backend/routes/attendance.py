from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from datetime import datetime, timezone
from backend.extensions import db
from backend.models import Attendance, Geofence, User
from math import radians, sin, cos, sqrt, atan2

attendance_bp = Blueprint('attendance', __name__)

def haversine(lat1, lng1, lat2, lng2):
    R = 6371000
    phi1, phi2 = radians(lat1), radians(lat2)
    dphi = radians(lat2 - lat1)
    dlambda = radians(lng2 - lng1)
    a = sin(dphi/2)**2 + cos(phi1)*cos(phi2)*sin(dlambda/2)**2
    return R * 2 * atan2(sqrt(a), sqrt(1-a))

@attendance_bp.route('/checkin', methods=['POST'])
@jwt_required()
def checkin():
    user_id = get_jwt_identity()
    data = request.get_json()
    lat, lng = data['lat'], data['lng']

    geofences = Geofence.query.filter_by(assigned_to=user_id).all()
    closest = None
    for gf in geofences:
        dist = haversine(lat, lng, gf.center_lat, gf.center_lng)
        if dist <= gf.radius_meters:
            closest = gf
            break

    att = Attendance(
        user_id=user_id,
        type='check-in',
        lat=lat, lng=lng,
        geofence_id=closest.id if closest else None,
        status='inside' if closest else 'outside'
    )
    db.session.add(att)
    db.session.commit()
    return jsonify({
        'id': att.id, 'status': att.status,
        'geofence': closest.name if closest else None,
        'message': 'Check-in successful' if closest else 'Check-in outside assigned area'
    }), 201

@attendance_bp.route('/checkout', methods=['POST'])
@jwt_required()
def checkout():
    user_id = get_jwt_identity()
    data = request.get_json()
    lat, lng = data['lat'], data['lng']

    geofences = Geofence.query.filter_by(assigned_to=user_id).all()
    closest = None
    for gf in geofences:
        dist = haversine(lat, lng, gf.center_lat, gf.center_lng)
        if dist <= gf.radius_meters:
            closest = gf
            break

    att = Attendance(
        user_id=user_id,
        type='check-out',
        lat=lat, lng=lng,
        geofence_id=closest.id if closest else None,
        status='inside' if closest else 'outside'
    )
    db.session.add(att)
    db.session.commit()
    return jsonify({
        'id': att.id, 'status': att.status,
        'geofence': closest.name if closest else None,
        'message': 'Check-out successful' if closest else 'Check-out outside assigned area'
    }), 201

@attendance_bp.route('/today', methods=['GET'])
@jwt_required()
def today():
    user_id = request.args.get('user_id') or get_jwt_identity()
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    records = Attendance.query.filter(
        Attendance.user_id == user_id,
        Attendance.timestamp >= today_start
    ).order_by(Attendance.timestamp.asc()).all()
    return jsonify([{
        'id': r.id, 'type': r.type, 'status': r.status,
        'lat': r.lat, 'lng': r.lng,
        'geofence_id': r.geofence_id,
        'timestamp': r.timestamp.isoformat()
    } for r in records])

@attendance_bp.route('/history', methods=['GET'])
@jwt_required()
def history():
    user_id = request.args.get('user_id')
    from_str = request.args.get('from')
    to_str = request.args.get('to')

    query = Attendance.query.filter_by(user_id=user_id)
    if from_str:
        query = query.filter(Attendance.timestamp >= datetime.fromisoformat(from_str))
    if to_str:
        query = query.filter(Attendance.timestamp <= datetime.fromisoformat(to_str))

    records = query.order_by(Attendance.timestamp.asc()).all()
    return jsonify([{
        'id': r.id, 'type': r.type, 'status': r.status,
        'lat': r.lat, 'lng': r.lng,
        'timestamp': r.timestamp.isoformat()
    } for r in records])
