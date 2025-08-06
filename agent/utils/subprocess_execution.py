import io
import os
from contextlib import redirect_stdout, redirect_stderr
from multiprocessing import Process, Pipe
from multiprocessing.connection import Connection


def process_wrapper(conn: Connection, code: str, state: dict, environment: dict):
    # Set up the environment for the subprocess
    os.environ.clear()
    os.environ.update(environment)

    # Set stdout/stderr output buffers
    stdout_buff = io.StringIO()
    stderr_buff = io.StringIO()
    with redirect_stdout(stdout_buff), redirect_stderr(stderr_buff):
        try:
            exec(code, state)
            return_code = 0
        except SystemExit as e:
            return_code = e.code if isinstance(e.code, int) else 0
        except Exception:
            return_code = 1

    # Capture the output and error streams
    captured_stdout = stdout_buff.getvalue()
    captured_stderr = stderr_buff.getvalue()
    response = (
        return_code,
        captured_stdout,
        captured_stderr,
    )

    # Send the response back through the connection pipe
    conn.send(response)


__all__ = ["Process", "Pipe", "process_wrapper"]
