from flask import Flask
from backend.config import Config
from backend.extensions import db, jwt, cors

def create_app():
    app = Flask(__name__)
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

    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(locations_bp, url_prefix='/api/location')
    app.register_blueprint(stops_bp, url_prefix='/api/stops')
    app.register_blueprint(geofences_bp, url_prefix='/api/geofences')
    app.register_blueprint(vehicles_bp, url_prefix='/api/vehicles')
    app.register_blueprint(trips_bp, url_prefix='/api/trips')

    with app.app_context():
        db.create_all()

    return app
