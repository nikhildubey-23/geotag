import os
from flask import Flask, send_from_directory, request
from backend.config import Config
from backend.extensions import db, jwt, cors

def create_app():
    static_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public')
    app = Flask(__name__, static_folder=static_dir, static_url_path='')
    app.config.from_object(Config)

    db.init_app(app)
    jwt.init_app(app)
    cors.init_app(app)

    from backend.routes.auth import auth_bp
    from backend.routes.locations import locations_bp
    from backend.routes.stops import stops_bp
    from backend.routes.geofences import geofences_bp
    from backend.routes.vehicles import vehicles_bp
    from backend.routes.trips import trips_bp
    from backend.routes.attendance import attendance_bp
    from backend.routes.admin import admin_bp
    from backend.routes.alerts import alerts_bp

    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(locations_bp, url_prefix='/api/location')
    app.register_blueprint(stops_bp, url_prefix='/api/stops')
    app.register_blueprint(geofences_bp, url_prefix='/api/geofences')
    app.register_blueprint(vehicles_bp, url_prefix='/api/vehicles')
    app.register_blueprint(trips_bp, url_prefix='/api/trips')
    app.register_blueprint(attendance_bp, url_prefix='/api/attendance')
    app.register_blueprint(admin_bp, url_prefix='/api/admin')
    app.register_blueprint(alerts_bp, url_prefix='/api/alerts')

    @app.route('/')
    def index():
        return send_from_directory(static_dir, 'login.html')

    @app.errorhandler(404)
    def not_found(e):
        if request.path.startswith('/api/'):
            return {'error': 'Not found'}, 404
        path = request.path.lstrip('/')
        full_path = os.path.join(static_dir, path)
        if os.path.exists(full_path):
            return send_from_directory(static_dir, path)
        return send_from_directory(static_dir, 'login.html')

    with app.app_context():
        db.create_all()

    return app
