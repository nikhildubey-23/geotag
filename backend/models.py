import uuid
from datetime import datetime, timezone
from backend.extensions import db

def generate_uuid():
    return str(uuid.uuid4())

class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.String(36), primary_key=True, default=generate_uuid)
    name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(100), unique=True, nullable=False)
    password_hash = db.Column(db.String(256), nullable=False)
    role = db.Column(db.String(20), nullable=False, default='marketing')
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    telegram_bot_token = db.Column(db.String(200))
    telegram_chat_id = db.Column(db.String(100))

    vehicles = db.relationship('Vehicle', backref='user')
    locations = db.relationship('Location', backref='user', lazy='dynamic')
    stops = db.relationship('Stop', backref='user', lazy='dynamic')

class Vehicle(db.Model):
    __tablename__ = 'vehicles'
    id = db.Column(db.String(36), primary_key=True, default=generate_uuid)
    user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False)
    number = db.Column(db.String(50), nullable=False)
    model = db.Column(db.String(100), nullable=False)
    mileage_kmpl = db.Column(db.Float, nullable=False)

class Location(db.Model):
    __tablename__ = 'locations'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False)
    lat = db.Column(db.Float, nullable=False)
    lng = db.Column(db.Float, nullable=False)
    accuracy = db.Column(db.Float)
    speed = db.Column(db.Float)
    timestamp = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

class Stop(db.Model):
    __tablename__ = 'stops'
    id = db.Column(db.String(36), primary_key=True, default=generate_uuid)
    user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False)
    lat = db.Column(db.Float, nullable=False)
    lng = db.Column(db.Float, nullable=False)
    started_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    ended_at = db.Column(db.DateTime)
    tag_reason = db.Column(db.String(200))
    lead_name = db.Column(db.String(200))
    photo_base64 = db.Column(db.Text)
    photo_mime = db.Column(db.String(50))
    stop_type = db.Column(db.String(20), default='stop')

class Geofence(db.Model):
    __tablename__ = 'geofences'
    id = db.Column(db.String(36), primary_key=True, default=generate_uuid)
    admin_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False)
    name = db.Column(db.String(100), nullable=False)
    center_lat = db.Column(db.Float, nullable=False)
    center_lng = db.Column(db.Float, nullable=False)
    radius_meters = db.Column(db.Float, nullable=False)
    assigned_to = db.Column(db.String(36), db.ForeignKey('users.id'))

class Trip(db.Model):
    __tablename__ = 'trips'
    id = db.Column(db.String(36), primary_key=True, default=generate_uuid)
    user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False)
    vehicle_id = db.Column(db.String(36), db.ForeignKey('vehicles.id'), nullable=False)
    date = db.Column(db.Date, nullable=False)
    total_km = db.Column(db.Float, default=0)
    petrol_cost = db.Column(db.Float, default=0)
    petrol_price_per_liter = db.Column(db.Float, default=100)

class Attendance(db.Model):
    __tablename__ = 'attendance'
    id = db.Column(db.String(36), primary_key=True, default=generate_uuid)
    user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False)
    type = db.Column(db.String(20), nullable=False)
    timestamp = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    lat = db.Column(db.Float, nullable=False)
    lng = db.Column(db.Float, nullable=False)
    geofence_id = db.Column(db.String(36), db.ForeignKey('geofences.id'))
    status = db.Column(db.String(20))
