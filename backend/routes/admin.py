from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from werkzeug.security import generate_password_hash
from datetime import datetime, timezone, timedelta
from backend.extensions import db
from backend.models import User, Stop, Location, Attendance, Vehicle, Geofence, Trip

admin_bp = Blueprint('admin', __name__)

def admin_required():
    user_id = get_jwt_identity()
    admin = User.query.get(user_id)
    if not admin or admin.role != 'admin':
        return None
    return admin

@admin_bp.route('/create-user', methods=['POST'])
@jwt_required()
def create_user():
    admin_id = get_jwt_identity()
    admin = User.query.get(admin_id)
    if not admin or admin.role != 'admin':
        return jsonify({'error': 'Admin access required'}), 403

    data = request.get_json()
    if User.query.filter_by(email=data['email']).first():
        return jsonify({'error': 'Email already exists'}), 400

    user = User(
        name=data['name'],
        email=data['email'],
        password_hash=generate_password_hash(data['password']),
        role='marketing'
    )
    db.session.add(user)
    db.session.commit()
    return jsonify({'message': 'Marketing user created', 'email': data['email']}), 201

@admin_bp.route('/bulk-import', methods=['POST'])
@jwt_required()
def bulk_import():
    admin = admin_required()
    if not admin:
        return jsonify({'error': 'Admin access required'}), 403

    data = request.get_json()
    users = data.get('users', [])
    created = 0
    errors = []

    for u in users:
        name = u.get('name', '').strip()
        email = u.get('email', '').strip()
        password = u.get('password', 'changeme123')
        if not name or not email:
            errors.append(f'Missing name or email: {email}')
            continue
        if User.query.filter_by(email=email).first():
            errors.append(f'Email exists: {email}')
            continue
        db.session.add(User(
            name=name, email=email,
            password_hash=generate_password_hash(password),
            role='marketing'
        ))
        created += 1

    db.session.commit()
    return jsonify({'created': created, 'errors': errors})

@admin_bp.route('/stats', methods=['GET'])
@jwt_required()
def get_stats():
    admin = admin_required()
    if not admin:
        return jsonify({'error': 'Admin access required'}), 403

    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    marketing_users = User.query.filter_by(role='marketing').count()

    online = 0
    for u in User.query.filter_by(role='marketing').all():
        loc = Location.query.filter_by(user_id=u.id).order_by(Location.timestamp.desc()).first()
        if loc and loc.timestamp and (datetime.now(timezone.utc) - loc.timestamp).total_seconds() < 300:
            online += 1

    today_stops = Stop.query.filter(Stop.started_at >= today_start).count()
    today_distance = db.session.query(db.func.sum(Trip.total_km)).filter(Trip.date == today_start.date()).scalar() or 0
    from backend.routes.alerts import sos_alerts
    sos_count = len(sos_alerts)

    return jsonify({
        'total_users': marketing_users,
        'online': online,
        'today_stops': today_stops,
        'today_distance': round(today_distance, 1),
        'sos_count': sos_count
    })

@admin_bp.route('/backup', methods=['GET'])
@jwt_required()
def backup():
    admin = admin_required()
    if not admin:
        return jsonify({'error': 'Admin access required'}), 403

    users = User.query.all()
    stops = Stop.query.all()
    locations = Location.query.all()
    attendances = Attendance.query.all()
    vehicles = Vehicle.query.all()
    geofences = Geofence.query.all()

    return jsonify({
        'exported_at': datetime.now(timezone.utc).isoformat(),
        'users': [{'id': u.id, 'name': u.name, 'email': u.email, 'role': u.role, 'created_at': u.created_at.isoformat() if u.created_at else None} for u in users],
        'stops': [{'id': s.id, 'user_id': s.user_id, 'lat': s.lat, 'lng': s.lng, 'lead_name': s.lead_name, 'tag_reason': s.tag_reason, 'started_at': s.started_at.isoformat() if s.started_at else None, 'ended_at': s.ended_at.isoformat() if s.ended_at else None} for s in stops],
        'locations': [{'id': l.id, 'user_id': l.user_id, 'lat': l.lat, 'lng': l.lng, 'timestamp': l.timestamp.isoformat() if l.timestamp else None} for l in locations[-5000:]],
        'attendance': [{'id': a.id, 'user_id': a.user_id, 'type': a.type, 'timestamp': a.timestamp.isoformat() if a.timestamp else None, 'status': a.status} for a in attendances],
        'vehicles': [{'id': v.id, 'user_id': v.user_id, 'number': v.number, 'model': v.model, 'mileage_kmpl': v.mileage_kmpl} for v in vehicles],
        'geofences': [{'id': g.id, 'name': g.name, 'center_lat': g.center_lat, 'center_lng': g.center_lng, 'radius_meters': g.radius_meters, 'assigned_to': g.assigned_to} for g in geofences]
    })