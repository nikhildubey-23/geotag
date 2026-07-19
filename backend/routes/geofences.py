from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from backend.extensions import db
from backend.models import Geofence

geofences_bp = Blueprint('geofences', __name__)

@geofences_bp.route('', methods=['POST'])
@jwt_required()
def create_geofence():
    admin_id = get_jwt_identity()
    data = request.get_json()
    gf = Geofence(
        admin_id=admin_id,
        name=data['name'],
        center_lat=data['center_lat'],
        center_lng=data['center_lng'],
        radius_meters=data['radius_meters'],
        assigned_to=data.get('assigned_to')
    )
    db.session.add(gf)
    db.session.commit()
    return jsonify({'id': gf.id, 'message': 'Geofence created'}), 201

@geofences_bp.route('', methods=['GET'])
@jwt_required()
def list_geofences():
    geofences = Geofence.query.all()
    return jsonify([{
        'id': g.id, 'name': g.name,
        'center_lat': g.center_lat, 'center_lng': g.center_lng,
        'radius_meters': g.radius_meters,
        'assigned_to': g.assigned_to
    } for g in geofences])

@geofences_bp.route('/<geofence_id>', methods=['DELETE'])
@jwt_required()
def delete_geofence(geofence_id):
    gf = Geofence.query.get_or_404(geofence_id)
    db.session.delete(gf)
    db.session.commit()
    return jsonify({'message': 'Geofence deleted'})
