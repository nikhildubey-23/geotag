import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from backend.app import create_app
from backend.extensions import db
from backend.models import User
from werkzeug.security import generate_password_hash
from sqlalchemy import inspect, text

app = create_app()

with app.app_context():
    inspector = inspect(db.engine)
    columns = [c['name'] for c in inspector.get_columns('stops')]
    if 'lead_name' not in columns:
        db.session.execute(text('ALTER TABLE stops ADD COLUMN lead_name VARCHAR(200)'))
        db.session.commit()
        print('Migration: added lead_name column to stops table')

    if not User.query.filter_by(role='admin').first():
        db.session.add(User(
            name='Admin',
            email='admin@geotag.com',
            password_hash=generate_password_hash('admin123'),
            role='admin'
        ))
        db.session.commit()
        print('Admin user created: admin@geotag.com / admin123')

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
