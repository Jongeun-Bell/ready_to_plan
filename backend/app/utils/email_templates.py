# app/utils/email_templates.py

def verification_email_html(code: str) -> str:
    return f"""
<!DOCTYPE html>
<html>
  <body style="font-family: Arial, sans-serif; background:#f9fafb; padding:24px;">
    <div style="max-width:480px; margin:0 auto; background:#ffffff; border-radius:8px; padding:24px;">
      <h2 style="margin-top:0;">Verify your email</h2>
      <p>Thanks for signing up for <strong>Ready To Plan</strong>.</p>

      <p>Your verification code:</p>

      <div style="
        font-size:24px;
        font-weight:bold;
        letter-spacing:4px;
        background:#f3f4f6;
        padding:16px;
        text-align:center;
        border-radius:6px;
      ">
        {code}
      </div>

      <p style="margin-top:24px; font-size:14px; color:#555;">
        This code expires in 5 minutes.
        <br />
        If you didn’t request this, you can safely ignore this email.
      </p>
    </div>
  </body>
</html>
"""
