"""CyntrolX Docs - local SMTP sink for end-to-end tests (not for production).

Accepts every message and writes it to OUT_DIR as <n>.eml plus <n>.html (the
HTML part) so tests and screenshots can inspect what the app sent.

    python -I tests/e2e/smtp-sink.py <port> <out_dir>
"""
import threading
import email
import email.policy
import pathlib
import sys

from aiosmtpd.controller import Controller


class Sink:
    def __init__(self, out: pathlib.Path):
        self.out = out
        self.count = 0

    async def handle_DATA(self, server, session, envelope):
        self.count += 1
        base = self.out / f"{self.count:04d}"
        base.with_suffix(".eml").write_bytes(envelope.content)
        msg = email.message_from_bytes(envelope.content, policy=email.policy.default)
        part = msg.get_body(preferencelist=("html",))
        if part is not None:
            base.with_suffix(".html").write_text(part.get_content(), encoding="utf-8")
        meta = f"From: {msg['From']}\nTo: {msg['To']}\nCc: {msg.get('Cc','')}\nSubject: {msg['Subject']}\n"
        base.with_suffix(".txt").write_text(meta, encoding="utf-8")
        print(f"[smtp] {self.count}: {msg['Subject']} -> {msg['To']}", flush=True)
        return "250 OK"


def main():
    port = int(sys.argv[1])
    out = pathlib.Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    controller = Controller(Sink(out), hostname="127.0.0.1", port=port)
    controller.start()
    print(f"[smtp] listening on 127.0.0.1:{port}, writing to {out}", flush=True)
    try:
        threading.Event().wait()
    finally:
        controller.stop()


if __name__ == "__main__":
    main()
