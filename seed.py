import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from backend.app import create_app
from backend.extensions import db
from backend.models import User
from werkzeug.security import generate_password_hash

app = create_app()

with app.app_context():
    db.drop_all()
    db.create_all()

    admin = User(
        name='Admin',
        email='admin@geotag.com',
        password_hash=generate_password_hash('admin123'),
        role='admin'
    )
    db.session.add(admin)
    db.session.commit()

    print('Database ready!')
    print('Admin login: admin@geotag.com / admin123')
    print('Marketing users can self-register from the login page.')
