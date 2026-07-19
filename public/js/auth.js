const API = '/api';

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const showRegister = document.getElementById('showRegister');
    const showLogin = document.getElementById('showLogin');
    const loginCard = document.querySelector('.login-card');
    const registerCard = document.querySelector('.register-card');
    const loginError = document.getElementById('loginError');
    const registerError = document.getElementById('registerError');

    const token = localStorage.getItem('token');
    const role = localStorage.getItem('role');
    if (token && role) {
        window.location.href = role === 'admin' ? 'index.html' : 'marketing.html';
    }

    if (showRegister) {
        showRegister.addEventListener('click', (e) => {
            e.preventDefault();
            loginCard.style.display = 'none';
            registerCard.style.display = 'block';
        });
    }

    if (showLogin) {
        showLogin.addEventListener('click', (e) => {
            e.preventDefault();
            loginCard.style.display = 'block';
            registerCard.style.display = 'none';
        });
    }

    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            loginError.textContent = '';
            const email = document.getElementById('email').value;
            const password = document.getElementById('password').value;
            
            try {
                const res = await fetch(`${API}/auth/login`, {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({email, password})
                });
                const data = await res.json();
                if (!res.ok) {
                    loginError.textContent = data.error || 'Login failed';
                    return;
                }
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data.user));
                localStorage.setItem('role', data.user.role);
                window.location.href = data.user.role === 'admin' ? 'index.html' : 'marketing.html';
            } catch (err) {
                loginError.textContent = 'Network error';
            }
        });
    }

    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            registerError.textContent = '';
            const name = document.getElementById('regName').value;
            const email = document.getElementById('regEmail').value;
            const password = document.getElementById('regPassword').value;
            const role = document.getElementById('regRole').value;
            
            try {
                const res = await fetch(`${API}/auth/register`, {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({name, email, password, role})
                });
                const data = await res.json();
                if (!res.ok) {
                    registerError.textContent = data.error || 'Registration failed';
                    return;
                }
                registerError.style.color = '#4caf50';
                registerError.textContent = 'Registration successful! You can now login.';
                setTimeout(() => {
                    loginCard.style.display = 'block';
                    registerCard.style.display = 'none';
                }, 1500);
            } catch (err) {
                registerError.textContent = 'Network error';
            }
        });
    }
});
