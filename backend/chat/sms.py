import base64
import json
import os
import urllib.parse
import urllib.request


def send_sms_otp(phone: str, code: str) -> tuple[bool, str]:
    """
    Send a 6-digit OTP via SMS.
    Priority:
      1. Twilio (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER)
      2. Fast2SMS (FAST2SMS_API_KEY) — popular for Indian (+91) numbers
      3. Demo fallback (when no SMS provider credentials are set yet)
    Returns (sms_sent: bool, provider_label: str).
    """
    body = f"Your ConnectX verification code is {code}. It expires in 5 minutes."

    # 1. Twilio
    sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    from_num = os.getenv("TWILIO_FROM_NUMBER", "").strip()
    if sid and token and from_num:
        try:
            url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"
            data = urllib.parse.urlencode(
                {"To": phone, "From": from_num, "Body": body}
            ).encode()
            auth = base64.b64encode(f"{sid}:{token}".encode()).decode()
            req = urllib.request.Request(
                url,
                data=data,
                headers={"Authorization": f"Basic {auth}"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                if 200 <= resp.status < 300:
                    return True, "twilio"
        except Exception as exc:
            print(f"[ConnectX SMS] Twilio error: {exc}")

    # 2. Fast2SMS (India)
    f2s_key = os.getenv("FAST2SMS_API_KEY", "").strip()
    if f2s_key:
        digits = "".join(ch for ch in phone if ch.isdigit())
        indian_num = digits[-10:] if len(digits) >= 10 else digits
        try:
            payload = json.dumps(
                {
                    "route": "otp",
                    "variables_values": code,
                    "numbers": indian_num,
                }
            ).encode()
            req = urllib.request.Request(
                "https://www.fast2sms.com/dev/bulkV2",
                data=payload,
                headers={
                    "authorization": f2s_key,
                    "Content-Type": "application/json",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                if 200 <= resp.status < 300:
                    return True, "fast2sms"
        except Exception as exc:
            print(f"[ConnectX SMS] Fast2SMS error: {exc}")

    return False, "demo"
