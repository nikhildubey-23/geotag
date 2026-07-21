from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from datetime import datetime, timezone
from backend.extensions import db
from backend.models import Stop

stops_bp = Blueprint('stops', __name__)

@stops_bp.route('/start', methods=['POST'])
@jwt_required()
def start_stop():
    user_id = get_jwt_identity()
    data = request.get_json()
    stop = Stop(
        user_id=user_id,
        lat=data['lat'],
        lng=data['lng'],
        stop_type=data.get('stop_type', 'stop'),
        lead_name=data.get('lead_name'),
        photo_base64=data.get('photo_base64'),
        photo_mime=data.get('photo_mime')
    )
    db.session.add(stop)
    db.session.commit()
    return jsonify({'id': stop.id, 'started_at': stop.started_at.isoformat()}), 201

@stops_bp.route('/end/<stop_id>', methods=['PUT'])
@jwt_required()
def end_stop(stop_id):
    stop = Stop.query.get_or_404(stop_id)
    data = request.get_json()
    stop.ended_at = datetime.now(timezone.utc)
    stop.tag_reason = data.get('tag_reason', '')
    if data.get('lead_name'):
        stop.lead_name = data.get('lead_name')
    db.session.commit()
    return jsonify({'message': 'Stop updated'})

@stops_bp.route('/search-lead', methods=['GET'])
@jwt_required()
def search_lead():
    q = request.args.get('q', '').strip()
    if not q:
        return jsonify([])
    stops = Stop.query.filter(
        Stop.lead_name.ilike(f'%{q}%')
    ).order_by(Stop.started_at.desc()).limit(50).all()
    return jsonify([{
        'id': s.id, 'user_id': s.user_id, 'user_name': s.user.name if s.user else 'Unknown',
        'lat': s.lat, 'lng': s.lng,
        'lead_name': s.lead_name, 'tag_reason': s.tag_reason,
        'started_at': s.started_at.isoformat() if s.started_at else None,
        'ended_at': s.ended_at.isoformat() if s.ended_at else None,
        'duration_minutes': ((s.ended_at - s.started_at).total_seconds() / 60) if s.ended_at else None
    } for s in stops])

@stops_bp.route('/list/<user_id>', methods=['GET'])
@jwt_required()
def get_stops(user_id):
    date_str = request.args.get('date')
    type_filter = request.args.get('type')
    query = Stop.query.filter_by(user_id=user_id)
    if type_filter:
        query = query.filter_by(stop_type=type_filter)
    if date_str:
        from datetime import date
        d = date.fromisoformat(date_str)
        query = query.filter(
            Stop.started_at >= datetime(d.year, d.month, d.day, tzinfo=timezone.utc),
            Stop.started_at < datetime(d.year, d.month, d.day + 1, tzinfo=timezone.utc)
        )
    stops = query.order_by(Stop.started_at.asc()).all()
    return jsonify([{
        'id': s.id, 'lat': s.lat, 'lng': s.lng,
        'started_at': s.started_at.isoformat(),
        'ended_at': s.ended_at.isoformat() if s.ended_at else None,
        'tag_reason': s.tag_reason,
        'lead_name': s.lead_name,
        'stop_type': s.stop_type,
        'photo_base64': s.photo_base64,
        'photo_mime': s.photo_mime,
        'duration_minutes': ((s.ended_at - s.started_at).total_seconds() / 60) if s.ended_at else None
    } for s in stops])
