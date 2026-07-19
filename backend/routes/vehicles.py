from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from backend.extensions import db
from backend.models import Vehicle

vehicles_bp = Blueprint('vehicles', __name__)

@vehicles_bp.route('', methods=['POST'])
@jwt_required()
def register_vehicle():
    user_id = get_jwt_identity()
    existing = Vehicle.query.filter_by(user_id=user_id).first()
    if existing:
        existing.number = request.json['number']
        existing.model = request.json['model']
        existing.mileage_kmpl = request.json['mileage_kmpl']
    else:
        vehicle = Vehicle(
            user_id=user_id,
            number=request.json['number'],
            model=request.json['model'],
            mileage_kmpl=request.json['mileage_kmpl']
        )
        db.session.add(vehicle)
    db.session.commit()
    return jsonify({'message': 'Vehicle saved'}), 201

@vehicles_bp.route('/my', methods=['GET'])
@jwt_required()
def get_my_vehicle():
    user_id = get_jwt_identity()
    vehicle = Vehicle.query.filter_by(user_id=user_id).first()
    if not vehicle:
        return jsonify(None)
    return jsonify({
        'id': vehicle.id, 'number': vehicle.number,
        'model': vehicle.model, 'mileage_kmpl': vehicle.mileage_kmpl
    })

@vehicles_bp.route('/<user_id>', methods=['GET'])
@jwt_required()
def get_vehicle(user_id):
    vehicle = Vehicle.query.filter_by(user_id=user_id).first()
    if not vehicle:
        return jsonify(None)
    return jsonify({
        'id': vehicle.id, 'number': vehicle.number,
        'model': vehicle.model, 'mileage_kmpl': vehicle.mileage_kmpl
    })
