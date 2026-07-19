from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from datetime import datetime, date, timezone
from backend.extensions import db
from backend.models import Location, Vehicle, Trip, User
from math import radians, sin, cos, sqrt, atan2

trips_bp = Blueprint('trips', __name__)

def haversine(lat1, lng1, lat2, lng2):
    R = 6371000
    phi1, phi2 = radians(lat1), radians(lat2)
    dphi = radians(lat2 - lat1)
    dlambda = radians(lng2 - lng1)
    a = sin(dphi/2)**2 + cos(phi1)*cos(phi2)*sin(dlambda/2)**2
    return R * 2 * atan2(sqrt(a), sqrt(1-a))

@trips_bp.route('/calculate', methods=['GET'])
@jwt_required()
def calculate_trip():
    user_id = request.args.get('user_id')
    from_str = request.args.get('from')
    to_str = request.args.get('to')

    vehicle = Vehicle.query.filter_by(user_id=user_id).first()
    if not vehicle:
        return jsonify({'error': 'No vehicle registered'}), 400

    from_dt = datetime.fromisoformat(from_str) if from_str else datetime.now(timezone.utc).replace(hour=0, minute=0, second=0)
    to_dt = datetime.fromisoformat(to_str) if to_str else datetime.now(timezone.utc)

    locations = Location.query.filter(
        Location.user_id == user_id,
        Location.timestamp >= from_dt,
        Location.timestamp <= to_dt
    ).order_by(Location.timestamp.asc()).all()

    total_km = 0
    for i in range(1, len(locations)):
        total_km += haversine(
            locations[i-1].lat, locations[i-1].lng,
            locations[i].lat, locations[i].lng
        ) / 1000

    petrol_price = float(request.args.get('petrol_price', 100))
    petrol_cost = (total_km / vehicle.mileage_kmpl) * petrol_price

    trip_date = from_dt.date()
    existing = Trip.query.filter_by(user_id=user_id, date=trip_date).first()
    if existing:
        existing.total_km = round(total_km, 2)
        existing.petrol_cost = round(petrol_cost, 2)
        existing.petrol_price_per_liter = petrol_price
    else:
        trip = Trip(
            user_id=user_id,
            vehicle_id=vehicle.id,
            date=trip_date,
            total_km=round(total_km, 2),
            petrol_cost=round(petrol_cost, 2),
            petrol_price_per_liter=petrol_price
        )
        db.session.add(trip)
    db.session.commit()

    return jsonify({
        'total_km': round(total_km, 2),
        'petrol_cost': round(petrol_cost, 2),
        'mileage_kmpl': vehicle.mileage_kmpl,
        'petrol_price': petrol_price,
        'vehicle_number': vehicle.number,
        'vehicle_model': vehicle.model
    })

@trips_bp.route('/history', methods=['GET'])
@jwt_required()
def trip_history():
    user_id = request.args.get('user_id')
    query = Trip.query.filter_by(user_id=user_id).order_by(Trip.date.desc()).all()
    return jsonify([{
        'date': t.date.isoformat(),
        'total_km': t.total_km,
        'petrol_cost': t.petrol_cost,
        'petrol_price_per_liter': t.petrol_price_per_liter
    } for t in query])

@trips_bp.route('/marketing-list', methods=['GET'])
@jwt_required()
def marketing_list():
    users = User.query.filter(User.role == 'marketing').all()
    return jsonify([{
        'id': u.id, 'name': u.name, 'email': u.email
    } for u in users])
