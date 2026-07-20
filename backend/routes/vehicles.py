from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from backend.extensions import db
from backend.models import Vehicle

vehicles_bp = Blueprint('vehicles', __name__)

@vehicles_bp.route('', methods=['POST'])
@jwt_required()
def register_vehicle():
    user_id = get_jwt_identity()
    data = request.get_json()
    vehicle = Vehicle(
        user_id=user_id,
        number=data['number'],
        model=data['model'],
        mileage_kmpl=data['mileage_kmpl']
    )
    db.session.add(vehicle)
    db.session.commit()
    return jsonify({'id': vehicle.id, 'message': 'Vehicle added'}), 201

@vehicles_bp.route('/list', methods=['GET'])
@jwt_required()
def list_vehicles():
    user_id = get_jwt_identity()
    vehicles = Vehicle.query.filter_by(user_id=user_id).all()
    return jsonify([{
        'id': v.id, 'number': v.number,
        'model': v.model, 'mileage_kmpl': v.mileage_kmpl
    } for v in vehicles])

@vehicles_bp.route('/<user_id>', methods=['GET'])
@jwt_required()
def get_vehicles(user_id):
    vehicles = Vehicle.query.filter_by(user_id=user_id).all()
    return jsonify([{
        'id': v.id, 'number': v.number,
        'model': v.model, 'mileage_kmpl': v.mileage_kmpl
    } for v in vehicles])

@vehicles_bp.route('/<vehicle_id>', methods=['DELETE'])
@jwt_required()
def delete_vehicle(vehicle_id):
    v = Vehicle.query.get_or_404(vehicle_id)
    db.session.delete(v)
    db.session.commit()
    return jsonify({'message': 'Vehicle deleted'})
