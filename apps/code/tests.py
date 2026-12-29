"""Security and execution tests for apps.code sandbox (_is_safe_code AST filter & isolated runner)."""
from django.test import SimpleTestCase

from apps.code.services.runner import run_single
from apps.code.views import _is_safe_code


class CodeSandboxSecurityTests(SimpleTestCase):
    def test_safe_school_python_and_js_pass_ast_filter(self):
        ok_py, msg_py = _is_safe_code('import math\nprint(int(math.sqrt(81)))\n', 'python')
        self.assertTrue(ok_py, msg_py)

        ok_js, msg_js = _is_safe_code('const xs = [1, 2, 3]; console.log(xs.length);', 'javascript')
        self.assertTrue(ok_js, msg_js)

    def test_blocks_dangerous_python_payloads(self):
        attacks = [
            'import os\nprint(os.listdir("."))',
            'import subprocess\nsubprocess.run(["id"])',
            'open("/etc/passwd").read()',
            'fn = eval\nfn("1+1")',
            '().__class__.__mro__[1].__subclasses__()',
            '# coding: raw_unicode_escape\nprint(1)',
            '__import__("socket")',
            'x = "A" * 10\n' + ('# pad\n' * 10000),  # > 50KB
        ]
        for payload in attacks:
            ok, reason = _is_safe_code(payload, 'python')
            self.assertFalse(ok, f'Payload unexpectedly passed AST filter: {payload[:60]} ({reason})')

    def test_blocks_dangerous_javascript_payloads(self):
        attacks = [
            'const fs = require("fs");',
            'console.log(process.env);',
            'console.log(globalThis.process);',
            '([]).constructor.constructor("return 1")();',
            'eval("1+1")',
            'fetch("http://169.254.169.254/latest/meta-data/")',
        ]
        for payload in attacks:
            ok, reason = _is_safe_code(payload, 'javascript')
            self.assertFalse(ok, f'JS payload unexpectedly passed filter: {payload} ({reason})')

    def test_isolated_python_runner_executes_clean_code(self):
        out, ok = run_single('print(6 * 7)', 'python')
        self.assertTrue(ok, out)
        self.assertEqual(out.strip(), '42')

    def test_isolated_runner_rejects_disabled_languages(self):
        out, ok = run_single('int main(){}', 'cpp')
        self.assertFalse(ok)
        self.assertIn('отключен', out.lower())
