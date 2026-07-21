from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from datetime import datetime, timezone
from backend.extensions import db
from backend.models import User

alerts_bp = Blueprint('alerts', __name__)

sos_alerts = []

@alerts_bp.route('/sos', methods=['POST'])
@jwt_required()
def send_sos():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    data = request.get_json() or {}
    sos_alerts.append({
        'user_id': user_id,
        'user_name': user.name if user else 'Unknown',
        'lat': data.get('lat'),
        'lng': data.get('lng'),
        'message': data.get('message', 'Need help!'),
        'timestamp': datetime.now(timezone.utc).isoformat()
    })
    if len(sos_alerts) > 100:
        sos_alerts[:] = sos_alerts[-50:]
    return jsonify({'message': 'SOS sent to admin'})

@alerts_bp.route('/sos/list', methods=['GET'])
@jwt_required()
def get_sos():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user or user.role != 'admin':
        return jsonify({'error': 'Admin access required'}), 403
    return jsonify(sos_alerts[-20:])

@alerts_bp.route('/telegram/setup', methods=['POST'])
@jwt_required()
def setup_telegram():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user or user.role != 'admin':
        return jsonify({'error': 'Admin access required'}), 403

    data = request.get_json()
    user.telegram_bot_token = data.get('bot_token')
    user.telegram_chat_id = data.get('chat_id')
    db.session.commit()

    return jsonify({'message': 'Telegram config saved'})

@alerts_bp.route('/telegram/config', methods=['GET'])
@jwt_required()
def get_telegram_config():
    user = User.query.get(get_jwt_identity())
    return jsonify({
        'bot_token': user.telegram_bot_token if user else None,
        'chat_id': user.telegram_chat_id if user else None
    })

@alerts_bp.route('/telegram/test', methods=['POST'])
@jwt_required()
def test_telegram():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user or not user.telegram_bot_token or not user.telegram_chat_id:
        return jsonify({'error': 'Telegram not configured'}), 400

    from backend.telegram_bot import send_telegram_alert
    success = send_telegram_alert(user_id, "✅ <b>GeoTag Test Alert</b>\nYour Telegram bot is working!")

    if success:
        return jsonify({'message': 'Test message sent!'})
    return jsonify({'error': 'Failed to send message'}), 500
