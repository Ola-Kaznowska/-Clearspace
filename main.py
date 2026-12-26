import threading
import time
import webbrowser
import socket
from app import app

def find_free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]

def run_flask(port):
    app.run(host="127.0.0.1", port=port, debug=False, use_reloader=False, threaded=True)

if __name__ == "__main__":
    port = find_free_port()
    threading.Thread(target=run_flask, args=(port,), daemon=True).start()
    time.sleep(1)
    try:
        import webview
        webview.create_window(
            "Clearspace — Digital Declutter",
            f"http://127.0.0.1:{port}",
            width=1440, height=920, min_size=(1050, 700),
            background_color="#101113"
        )
        webview.start()
    except ImportError:
        print("PyWebView is not installed. Opening Clearspace in your browser.")
        webbrowser.open(f"http://127.0.0.1:{port}")
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            pass
