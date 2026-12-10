import logging
import os

import requests

from .sso import client

logger = logging.getLogger("uvicorn.error")

# The mailbox in the tenant the mails are sent from, without it no mails are sent
MAIL_SENDER = os.environ.get("MAIL_SENDER", "").strip()


def send_mail(to: list[str], subject: str, body: str, cc: list[str] | None = None) -> None:
    """Sends a mail through Microsoft Graph, which needs the application permission Mail.Send."""
    token = client().acquire_token_for_client(scopes=["https://graph.microsoft.com/.default"])
    if "access_token" not in token:
        raise RuntimeError(token.get("error_description"))
    response = requests.post(
        f"https://graph.microsoft.com/v1.0/users/{MAIL_SENDER}/sendMail",
        headers={"Authorization": f"Bearer {token['access_token']}"},
        json={
            "message": {
                "subject": subject,
                "body": {"contentType": "Text", "content": body},
                "toRecipients": [{"emailAddress": {"address": address}} for address in to],
                "ccRecipients": [{"emailAddress": {"address": address}} for address in cc or []],
            }
        },
        timeout=30,
    )
    response.raise_for_status()


def send_team_mail(to: list[str], subject: str, body: str) -> None:
    """Mails the team of a department, when a sender is set. A failure is logged and does not stop anything."""
    to = list(dict.fromkeys(address for address in to if address))
    if not MAIL_SENDER or not to:
        return
    try:
        send_mail(to, subject, body)
    except Exception as exception:
        logger.warning("Mail to the team not sent: %s", exception)
