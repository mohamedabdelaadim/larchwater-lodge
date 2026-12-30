"""Local preview server for ./site"""
import functools, http.server
http.server.ThreadingHTTPServer.request_queue_size = 64
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', 8137), functools.partial(H, directory='site')).serve_forever()
