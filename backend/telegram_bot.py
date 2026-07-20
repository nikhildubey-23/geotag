import requests
from backend.models import User

def load_config(user_id):
    user = User.query.get(user_id)
    if user and user.telegram_bot_token and user.telegram_chat_id:
        return user.telegram_bot_token, user.telegram_chat_id
    return None, None

def send_telegram_alert(user_id, message):
    token, chat_id = load_config(user_id)
    if not token or not chat_id:
        return False
    try:
        url = f'https://api.telegram.org/bot{token}/sendMessage'
        requests.post(url, json={'chat_id': chat_id, 'text': message, 'parse_mode': 'HTML'}, timeout=5)
        return True
    except:
        return False
