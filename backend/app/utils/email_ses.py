# app/utils/email_ses.py

import boto3
import os
import logging
from app.utils.email_templates import verification_email_html

logger = logging.getLogger(__name__)

AWS_REGION = os.getenv("AWS_REGION", "ap-northeast-2")

# EC2 IAM Role을 자동으로 사용함
ses = boto3.client("ses", region_name=AWS_REGION)


def send_verification_email(to_email: str, code: str) -> None:
    subject = "[Ready To Plan] Email Verification"

    # 텍스트 메일 (fallback)
    body_text = f"""
Your verification code is:

{code}

If you did not request this, please ignore this email.
"""

    # HTML 메일
    body_html = verification_email_html(code)

    try:
        ses.send_email(
            Source=os.getenv("SES_SENDER_EMAIL"),
            Destination={"ToAddresses": [to_email]},
            Message={
                "Subject": {"Data": subject, "Charset": "UTF-8"},
                "Body": {
                    "Text": {"Data": body_text, "Charset": "UTF-8"},
                    "Html": {"Data": body_html, "Charset": "UTF-8"},
                },
            },
        )
        logger.info(f"Verification email sent to {to_email}")

    except Exception:
        logger.exception("Failed to send verification email")
        raise
