"""Regression tests for RoleAtlas risk-scoring and Gemini review gate in .github/pr-review-lite/review.py."""
from importlib.util import module_from_spec, spec_from_file_location
import io
import json
import os
from pathlib import Path
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent
SPEC = spec_from_file_location("pr_review_lite", ROOT / ".github/pr-review-lite/review.py")
review = module_from_spec(SPEC)
SPEC.loader.exec_module(review)


def changed(path, add=5, deleted=2, prev=None):
    item = {
        "filename": path,
        "additions": add,
        "deletions": deleted,
        "patch": "@@ -1,2 +1,5 @@\n" + "".join(f"+a{i}\n" for i in range(add)) + "".join(f"-d{i}\n" for i in range(deleted)),
    }
    if prev:
        item["previous_filename"] = prev
    return item


class ReviewScoreTest(unittest.TestCase):
    def assert_score(self, files, expected_grade, expected_score):
        result = review.score(files)
        self.assertEqual(result["grade"], expected_grade, files)
        self.assertEqual(result["score"], expected_score, files)

    def test_low_risk_docs_policy_and_tests(self):
        for path in [
            "README.md",
            "AGENTS.md",
            "backend/AGENTS.md",
            "docs/harness.md",
            "REVIEW.md",
            ".agents/skills/roleatlas-verify/SKILL.md",
            ".github/pull_request_template.md",
            "backend/src/test/java/com/roleatlas/collector/service/PiiMaskingServiceTest.java",
        ]:
            self.assert_score([changed(path)], "low", 8)

    def test_medium_risk_general_code_and_env_examples(self):
        for path in [
            "backend/build.gradle",
            "backend/src/main/java/com/roleatlas/posting/domain/JobPosting.java",
            "backend/src/main/java/com/roleatlas/api/RoleController.java",
            "backend/src/main/java/com/roleatlas/api/AuthorService.java",
            "docker-compose.yml",
            ".env.example",
            ".env.local.example",
            ".env.template",
            ".envrc.example",
            ".envrc.template",
        ]:
            self.assert_score([changed(path)], "medium", 32)

    def test_high_risk_secrets_including_envrc_harness_and_core_backend(self):
        for path in [
            ".env",
            ".env.local",
            ".env.production",
            ".envrc",
            ".envrc.local",
            "subdir/.envrc",
            "certs/server.pem",
            "config/private.key",
            "scripts/check-docs.mjs",
            ".githooks/pre-push",
            ".github/workflows/harness.yml",
            ".github/pr-review-lite/review.py",
            "backend/src/main/resources/db/migration/V1__init_schema.sql",
            "backend/src/main/java/com/roleatlas/collector/service/AtsCollectorService.java",
            "backend/src/main/java/com/roleatlas/dedup/service/DeduplicationService.java",
            "backend/src/main/java/com/roleatlas/extraction/service/LlmExtractionService.java",
            "backend/src/main/java/com/roleatlas/llm/Client.java",
            "backend/src/main/java/com/roleatlas/api/AuthFilter.java",
            "backend/src/main/java/com/roleatlas/api/JwtProvider.java",
            "backend/src/main/java/com/roleatlas/api/SecurityConfig.java",
            "backend/src/main/java/com/roleatlas/api/TokenAuth.java",
            "backend/src/main/java/com/roleatlas/auth/spec/AccessPolicy.java",
            "../outside.md",
        ]:
            self.assert_score([changed(path)], "high", 72)

    def test_renames_from_high_risk_paths_stay_high(self):
        self.assert_score(
            [changed("docs/renamed.md", prev="backend/src/main/java/com/roleatlas/collector/Old.java")],
            "high",
            72,
        )
        self.assert_score(
            [changed("docs/renamed.md", prev="scripts/old.mjs")],
            "high",
            72,
        )

    def test_ci_status_requires_all_three_required_checks(self):
        def mock_gh(runs, combined="success", total=0):
            def fake(endpoint, *, paginate=False, method="GET", data=None):
                if endpoint.endswith("/status"):
                    return {"state": combined, "total_count": total}
                return runs
            return fake

        all_ok = [
            {"name": "RoleAtlas verification", "status": "completed", "conclusion": "success"},
            {"name": "Backend verification", "status": "completed", "conclusion": "success"},
            {"name": "Frontend verification", "status": "completed", "conclusion": "success"},
        ]
        missing_frontend = [
            {"name": "RoleAtlas verification", "status": "completed", "conclusion": "success"},
            {"name": "Backend verification", "status": "completed", "conclusion": "success"},
        ]
        backend_skipped = [
            {"name": "RoleAtlas verification", "status": "completed", "conclusion": "success"},
            {"name": "Backend verification", "status": "completed", "conclusion": "skipped"},
            {"name": "Frontend verification", "status": "completed", "conclusion": "success"},
        ]
        frontend_failed = [
            {"name": "RoleAtlas verification", "status": "completed", "conclusion": "success"},
            {"name": "Backend verification", "status": "completed", "conclusion": "success"},
            {"name": "Frontend verification", "status": "completed", "conclusion": "failure"},
        ]
        with patch.object(review, "gh", side_effect=mock_gh(missing_frontend)):
            self.assertEqual(review.ci_status("o/r", "sha"), "pending")
        with patch.object(review, "gh", side_effect=mock_gh(backend_skipped)):
            self.assertEqual(review.ci_status("o/r", "sha"), "failed")
        with patch.object(review, "gh", side_effect=mock_gh(frontend_failed)):
            self.assertEqual(review.ci_status("o/r", "sha"), "failed")
        with patch.object(review, "gh", side_effect=mock_gh(all_ok)):
            self.assertEqual(review.ci_status("o/r", "sha"), "passed")

    def test_model_routing_and_allowlist(self):
        self.assertIsNone(review.select_model("low"))
        self.assertIsNone(review.select_model("low", "gpt-5.3-codex"))
        self.assertEqual(review.select_model("medium"), "gemini-helium")
        self.assertEqual(review.select_model("high"), "gemini-4-neon")
        self.assertEqual(review.select_model("medium", "gemini-4-neon"), "gemini-4-neon")
        self.assertEqual(review.select_model("high", "gemini-helium"), "gemini-helium")
        for bad in ("gpt-5.3-codex", "gemini-2.5-pro", "gemini-4-carbon", "gemini-4-hydrogen", "gemini-neon"):
            with self.assertRaises(ValueError):
                review.select_model("medium", bad)
            with self.assertRaises(ValueError):
                review.select_model("high", bad)

    def test_secret_patches_are_redacted_from_model_context(self):
        secret_files = [
            changed(".env"),
            changed(".env.production"),
            changed(".envrc"),
            changed("subdir/.envrc.local"),
            changed("certs/server.pem"),
            changed("config/private.key"),
            changed("store.p12"),
            changed("cert.pfx"),
            changed("trust.jks"),
            changed("app.keystore"),
            changed("docs/moved.txt", prev=".env.local"),
        ]
        for item in secret_files:
            item["patch"] = "@@ -1,1 +1,1 @@\n-OLD\n+SUPER_SECRET_TOKEN_VALUE"
        safe_files = [
            changed(".env.example"),
            changed(".envrc.example"),
            changed(".env.template"),
            changed("backend/src/main/java/com/roleatlas/api/RoleController.java"),
        ]
        pr = {"title": "t", "body": "b", "files": secret_files + safe_files}
        context_str, sanitized = review.build_model_context(pr, "rules")
        self.assertNotIn("SUPER_SECRET_TOKEN_VALUE", context_str)
        parsed = json.loads(context_str)
        by_path = {entry["path"]: entry for entry in parsed["files"]}
        for item in secret_files:
            self.assertEqual(by_path[item["filename"]]["patch"], review.SECRET_REDACTED_PATCH)
            self.assertTrue(by_path[item["filename"]].get("redacted"))
        for item in safe_files:
            self.assertNotIn("redacted", by_path[item["filename"]])
            self.assertIn("+a0", by_path[item["filename"]]["patch"])
        self.assertEqual(len(sanitized), len(secret_files) + len(safe_files))

    def test_gemini_rest_request_and_thought_filtering(self):
        pr = {
            "title": "Add role API",
            "body": "Implements endpoint",
            "files": [changed("backend/src/main/java/com/roleatlas/api/RoleController.java")],
        }
        review_obj = {
            "intent": "명확함",
            "architecture": "적절함",
            "assessments": {
                "intent": {"grade": "green", "reason_ko": "일치", "reason_en": "Matches"},
                "architecture": {"grade": "green", "reason_ko": "경계 준수", "reason_en": "Fits"},
                "tests": {"grade": "green", "reason_ko": "충분", "reason_en": "Covered"},
            },
            "comments": [],
        }
        captured = {}

        class FakeResponse(io.BytesIO):
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

        def fake_urlopen(req, timeout=0):
            captured["url"] = req.full_url
            captured["headers"] = {k.lower(): v for k, v in req.header_items()}
            captured["body"] = json.loads(req.data.decode())
            body = json.dumps({
                "candidates": [{
                    "finishReason": "STOP",
                    "content": {
                        "parts": [
                            {"text": "internal thinking...", "thought": True},
                            {"text": json.dumps(review_obj, ensure_ascii=False)},
                        ],
                    },
                }],
            }).encode()
            return FakeResponse(body)

        with patch.object(review, "urlopen", side_effect=fake_urlopen):
            result = review.gemini(pr, "test-api-key", "gemini-helium", "Korean", "# REVIEW")

        self.assertEqual(
            captured["url"],
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent",
        )
        self.assertEqual(captured["headers"]["x-goog-api-key"], "test-api-key")
        self.assertNotIn("authorization", captured["headers"])
        gen_cfg = captured["body"]["generationConfig"]
        self.assertEqual(gen_cfg["responseMimeType"], "application/json")
        self.assertEqual(gen_cfg["responseJsonSchema"], review.REVIEW_SCHEMA)
        self.assertEqual(gen_cfg["maxOutputTokens"], 8192)
        self.assertEqual(result["intent"], "명확함")

    def _run_github_review(self, files, *, env, gemini_result=None, gemini_side_effect=None,
                           check_runs_sequence=None, wait_ci=0, wait_codex=0,
                           issue_comments_sequence=None, monotonic_sequence=None,
                           pr_sequence=None):
        pr_obj = {
            "number": 42,
            "title": "Test PR",
            "body": "Body",
            "state": "open",
            "draft": False,
            "changed_files": len(files),
            "base": {"ref": "main", "sha": "base111"},
            "head": {"ref": "feat/test", "sha": "head222"},
            "labels": [],
        }
        actions = {"merged": False, "posted_reviews": [], "updated_reviews": [], "gemini_models": [], "sleeps": 0}
        default_checks = [
            {"name": "RoleAtlas verification", "status": "completed", "conclusion": "success"},
            {"name": "Backend verification", "status": "completed", "conclusion": "success"},
            {"name": "Frontend verification", "status": "completed", "conclusion": "success"},
        ]
        default_codex = self._codex_comment({
            "commit_sha": "head222", "status": "completed",
            "has_any_findings": False, "has_unresolved_findings": False,
        })
        seq = list(check_runs_sequence) if check_runs_sequence is not None else None
        seq_idx = {"i": 0}
        cseq = list(issue_comments_sequence) if issue_comments_sequence is not None else None
        cseq_idx = {"i": 0}
        pseq = list(pr_sequence) if pr_sequence is not None else None
        pseq_idx = {"i": 0}
        mseq = list(monotonic_sequence) if monotonic_sequence is not None else None
        mseq_idx = {"i": 0}

        def fake_gh(endpoint, *, paginate=False, method="GET", data=None):
            if endpoint.endswith("/pulls/42") and method == "GET":
                if pseq is None:
                    return dict(pr_obj)
                item = pseq[min(pseq_idx["i"], len(pseq) - 1)]
                pseq_idx["i"] += 1
                return dict(item)
            if "/files?" in endpoint:
                return files
            if "/issues/42/comments?" in endpoint:
                if cseq is None:
                    return default_codex
                item = cseq[min(cseq_idx["i"], len(cseq) - 1)]
                cseq_idx["i"] += 1
                if isinstance(item, Exception):
                    raise item
                return item
            if "/reviews?" in endpoint and method == "GET":
                return []
            if "/reviews/" in endpoint and method == "PUT":
                actions["updated_reviews"].append(data)
                return {"id": 9001}
            if "/reviews" in endpoint and method == "POST":
                actions["posted_reviews"].append(data)
                return {"id": 9001}
            if "/labels" in endpoint:
                return []
            if "/contents/REVIEW.md" in endpoint:
                import base64
                return {"content": base64.b64encode(b"# REVIEW").decode()}
            if "/check-runs?" in endpoint:
                if seq is None:
                    return default_checks
                idx = min(seq_idx["i"], len(seq) - 1)
                seq_idx["i"] += 1
                return seq[idx]
            if endpoint.endswith("/status"):
                return {"state": "success", "total_count": 0}
            if endpoint.endswith("/merge") and method == "PUT":
                actions["merged"] = True
                return {"merged": True}
            raise AssertionError(f"Unexpected gh call: {method} {endpoint}")

        def fake_gemini(pr, key, model, language, rules=None):
            actions["gemini_models"].append(model)
            if gemini_side_effect is not None:
                raise gemini_side_effect
            return gemini_result

        def fake_monotonic():
            if mseq is None:
                return 0.0
            val = mseq[min(mseq_idx["i"], len(mseq) - 1)]
            mseq_idx["i"] += 1
            return val

        def fake_sleep(_seconds):
            actions["sleeps"] += 1

        clean_env = {k: v for k, v in os.environ.items() if not k.startswith("PR_REVIEW_")}
        clean_env.update(env)
        with patch.dict(os.environ, clean_env, clear=True), \
             patch.object(review, "gh", side_effect=fake_gh), \
             patch.object(review, "gemini", side_effect=fake_gemini), \
             patch.object(review.time, "sleep", side_effect=fake_sleep), \
             patch.object(review.time, "monotonic", side_effect=fake_monotonic):
            review.github_review("AtraFelis/RoleAtlas", 42, "head222", post=True,
                                 merge_if_ready=True, wait_ci=wait_ci, wait_codex=wait_codex)
        return actions

    def test_github_review_routing_and_blocking_gate(self):
        clean_review = {
            "intent": "OK",
            "architecture": "OK",
            "assessments": {
                "intent": {"grade": "green", "reason_ko": "양호", "reason_en": "OK"},
                "architecture": {"grade": "green", "reason_ko": "양호", "reason_en": "OK"},
                "tests": {"grade": "green", "reason_ko": "양호", "reason_en": "OK"},
            },
            "comments": [],
        }
        blocking_review = {
            **clean_review,
            "comments": [{
                "path": "backend/src/main/java/com/roleatlas/api/RoleController.java",
                "line": 1,
                "severity": "blocking",
                "body": "[R-06] 경계 위반",
            }],
        }
        low_files = [changed("README.md")]
        med_files = [changed("backend/src/main/java/com/roleatlas/api/RoleController.java")]
        high_files = [changed("backend/src/main/java/com/roleatlas/collector/service/AtsCollectorService.java")]

        # risk:low skips Gemini completely and auto-merges when CI passes
        low_act = self._run_github_review(low_files, env={"PR_REVIEW_GEMINI_API_KEY": "k"}, gemini_result=clean_review)
        self.assertEqual(low_act["gemini_models"], [])
        self.assertTrue(low_act["merged"])

        # risk:medium uses gemini-helium and auto-merges on clean review + CI pass
        med_ok = self._run_github_review(med_files, env={"PR_REVIEW_GEMINI_API_KEY": "k"}, gemini_result=clean_review)
        self.assertEqual(med_ok["gemini_models"], ["gemini-helium"])
        self.assertTrue(med_ok["merged"])

        # risk:medium holds merge on blocking finding
        med_block = self._run_github_review(med_files, env={"PR_REVIEW_GEMINI_API_KEY": "k"}, gemini_result=blocking_review)
        self.assertEqual(med_block["gemini_models"], ["gemini-helium"])
        self.assertFalse(med_block["merged"])

        # risk:medium fails closed on missing API key
        med_nokey = self._run_github_review(med_files, env={}, gemini_result=clean_review)
        self.assertEqual(med_nokey["gemini_models"], [])
        self.assertFalse(med_nokey["merged"])

        # risk:medium fails closed on disallowed PR_REVIEW_MODEL
        med_badmodel = self._run_github_review(
            med_files,
            env={"PR_REVIEW_GEMINI_API_KEY": "k", "PR_REVIEW_MODEL": "gpt-5.3-codex"},
            gemini_result=clean_review,
        )
        self.assertEqual(med_badmodel["gemini_models"], [])
        self.assertFalse(med_badmodel["merged"])

        # risk:medium fails closed on Gemini API error
        med_err = self._run_github_review(
            med_files,
            env={"PR_REVIEW_GEMINI_API_KEY": "k"},
            gemini_side_effect=TimeoutError("timeout"),
        )
        self.assertEqual(med_err["gemini_models"], ["gemini-helium"])
        self.assertFalse(med_err["merged"])

        # risk:high uses gemini-4-neon and NEVER auto-merges even on clean review
        high_act = self._run_github_review(high_files, env={"PR_REVIEW_GEMINI_API_KEY": "k"}, gemini_result=clean_review)
        self.assertEqual(high_act["gemini_models"], ["gemini-4-neon"])
        self.assertFalse(high_act["merged"])

    def test_nonblocking_comments_move_to_summary_body_for_auto_merge(self):
        base_assessments = {
            "intent": {"grade": "green", "reason_ko": "양호", "reason_en": "OK"},
            "architecture": {"grade": "green", "reason_ko": "양호", "reason_en": "OK"},
            "tests": {"grade": "green", "reason_ko": "양호", "reason_en": "OK"},
        }
        nonblocking_review = {
            "intent": "OK",
            "architecture": "OK",
            "assessments": base_assessments,
            "comments": [
                {
                    "path": "backend/src/main/java/com/roleatlas/api/RoleController.java",
                    "line": 1,
                    "severity": "suggestion",
                    "body": "공통 헬퍼 추출 제안",
                },
                {
                    "path": "backend/src/main/java/com/roleatlas/api/RoleController.java",
                    "line": 2,
                    "severity": "minor",
                    "body": "사소한 중복 정리 제안",
                },
            ],
        }
        blocking_review = {
            "intent": "OK",
            "architecture": "OK",
            "assessments": base_assessments,
            "comments": [{
                "path": "backend/src/main/java/com/roleatlas/api/RoleController.java",
                "line": 1,
                "severity": "blocking",
                "body": "[R-06] 경계 위반",
            }],
        }
        minor_high_review = {
            "intent": "OK",
            "architecture": "OK",
            "assessments": base_assessments,
            "comments": [{
                "path": "backend/src/main/java/com/roleatlas/collector/service/AtsCollectorService.java",
                "line": 1,
                "severity": "minor",
                "body": "고위험 PR 사소한 제안",
            }],
        }
        med_files = [changed("backend/src/main/java/com/roleatlas/api/RoleController.java")]
        high_files = [changed("backend/src/main/java/com/roleatlas/collector/service/AtsCollectorService.java")]

        # Auto-mergeable risk:medium puts non-blocking notes in body with zero inline threads
        med_act = self._run_github_review(med_files, env={"PR_REVIEW_GEMINI_API_KEY": "k"}, gemini_result=nonblocking_review)
        self.assertTrue(med_act["merged"])
        self.assertEqual(med_act["posted_reviews"][0]["comments"], [])
        med_body = med_act["posted_reviews"][0]["body"]
        self.assertIn("RoleController.java:1", med_body)
        self.assertIn("RoleController.java:2", med_body)
        self.assertIn("공통 헬퍼 추출 제안", med_body)
        self.assertIn("사소한 중복 정리 제안", med_body)

        # Blocking finding stays as inline review thread
        block_act = self._run_github_review(med_files, env={"PR_REVIEW_GEMINI_API_KEY": "k"}, gemini_result=blocking_review)
        self.assertFalse(block_act["merged"])
        self.assertEqual(len(block_act["posted_reviews"][0]["comments"]), 1)

        # risk:high keeps minor notes as inline review threads
        high_act = self._run_github_review(high_files, env={"PR_REVIEW_GEMINI_API_KEY": "k"}, gemini_result=minor_high_review)
        self.assertFalse(high_act["merged"])
        self.assertEqual(len(high_act["posted_reviews"][0]["comments"]), 1)

        # ci == "unknown" keeps non-blocking notes as inline review threads
        with patch.object(review, "ci_status", return_value="unknown"):
            unknown_act = self._run_github_review(
                med_files,
                env={"PR_REVIEW_GEMINI_API_KEY": "k"},
                gemini_result=nonblocking_review,
            )
        self.assertFalse(unknown_act["merged"])
        self.assertEqual(len(unknown_act["posted_reviews"][0]["comments"]), 2)

        # ci: pending -> passed preserves non-blocking notes across PUT review body update
        pending_checks = [
            {"name": "RoleAtlas verification", "status": "in_progress", "conclusion": None},
            {"name": "Backend verification", "status": "completed", "conclusion": "success"},
            {"name": "Frontend verification", "status": "completed", "conclusion": "success"},
        ]
        passed_checks = [
            {"name": "RoleAtlas verification", "status": "completed", "conclusion": "success"},
            {"name": "Backend verification", "status": "completed", "conclusion": "success"},
            {"name": "Frontend verification", "status": "completed", "conclusion": "success"},
        ]
        pending_act = self._run_github_review(
            med_files,
            env={"PR_REVIEW_GEMINI_API_KEY": "k"},
            gemini_result=nonblocking_review,
            check_runs_sequence=[pending_checks, pending_checks, passed_checks],
            wait_ci=1,
        )
        self.assertTrue(pending_act["merged"])
        self.assertEqual(pending_act["posted_reviews"][0]["comments"], [])
        self.assertEqual(len(pending_act["updated_reviews"]), 1)
        updated_body = pending_act["updated_reviews"][0]["body"]
        self.assertIn("RoleController.java:1", updated_body)
        self.assertIn("RoleController.java:2", updated_body)
        self.assertIn("공통 헬퍼 추출 제안", updated_body)
        self.assertIn("사소한 중복 정리 제안", updated_body)

    def _codex_comment(self, code_review, security_review=None):
        state = {
            "code_review": code_review,
            "security_review": security_review or {
                "commit_sha": None,
                "has_any_findings": None,
                "has_unresolved_findings": None,
                "status": None,
            },
        }
        return [{
            "user": {"login": review.CODEX_LOGIN},
            "body": f"<!-- codex-review-state:v1 {json.dumps(state)} -->\nSummary",
        }]

    def test_codex_review_gate_states_and_polling(self):
        clean_review = {
            "intent": "OK",
            "architecture": "OK",
            "assessments": {
                "intent": {"grade": "green", "reason_ko": "양호", "reason_en": "OK"},
                "architecture": {"grade": "green", "reason_ko": "양호", "reason_en": "OK"},
                "tests": {"grade": "green", "reason_ko": "양호", "reason_en": "OK"},
            },
            "comments": [],
        }
        med_files = [changed("backend/src/main/java/com/roleatlas/api/RoleController.java")]

        running = self._codex_comment({
            "commit_sha": "head222", "status": "running",
            "has_any_findings": None, "has_unresolved_findings": None,
        })
        passed = self._codex_comment({
            "commit_sha": "head222", "status": "completed",
            "has_any_findings": False, "has_unresolved_findings": False,
        })
        findings = self._codex_comment({
            "commit_sha": "head222", "status": "completed",
            "has_any_findings": True, "has_unresolved_findings": True,
        })
        stale = self._codex_comment({
            "commit_sha": "oldsha0", "status": "completed",
            "has_any_findings": False, "has_unresolved_findings": False,
        })
        sec_running = self._codex_comment(
            {"commit_sha": "head222", "status": "completed",
             "has_any_findings": False, "has_unresolved_findings": False},
            {"commit_sha": "head222", "status": "running",
             "has_any_findings": None, "has_unresolved_findings": None},
        )
        sec_findings = self._codex_comment(
            {"commit_sha": "head222", "status": "completed",
             "has_any_findings": False, "has_unresolved_findings": False},
            {"commit_sha": "head222", "status": "completed",
             "has_any_findings": True, "has_unresolved_findings": True},
        )

        # running -> completed with 0 unresolved findings -> merges
        act_ok = self._run_github_review(
            med_files,
            env={"PR_REVIEW_GEMINI_API_KEY": "k"},
            gemini_result=clean_review,
            wait_codex=1,
            issue_comments_sequence=[running, passed],
            monotonic_sequence=[0.0, 10.0],
        )
        self.assertTrue(act_ok["merged"])

        # completed with unresolved findings -> holds merge
        act_findings = self._run_github_review(
            med_files,
            env={"PR_REVIEW_GEMINI_API_KEY": "k"},
            gemini_result=clean_review,
            wait_codex=1,
            issue_comments_sequence=[findings],
            monotonic_sequence=[0.0],
        )
        self.assertFalse(act_findings["merged"])

        # stale commit_sha -> times out -> holds merge
        act_stale = self._run_github_review(
            med_files,
            env={"PR_REVIEW_GEMINI_API_KEY": "k"},
            gemini_result=clean_review,
            wait_codex=1,
            issue_comments_sequence=[stale],
            monotonic_sequence=[0.0, 0.0, 100.0],
        )
        self.assertFalse(act_stale["merged"])

        # missing comment -> times out -> holds merge
        act_missing = self._run_github_review(
            med_files,
            env={"PR_REVIEW_GEMINI_API_KEY": "k"},
            gemini_result=clean_review,
            wait_codex=1,
            issue_comments_sequence=[[]],
            monotonic_sequence=[0.0, 0.0, 100.0],
        )
        self.assertFalse(act_missing["merged"])

        # API error -> fail-closed holds merge
        act_err = self._run_github_review(
            med_files,
            env={"PR_REVIEW_GEMINI_API_KEY": "k"},
            gemini_result=clean_review,
            wait_codex=1,
            issue_comments_sequence=[ValueError("api down")],
            monotonic_sequence=[0.0],
        )
        self.assertFalse(act_err["merged"])

        # security_review running or findings on head -> holds merge
        act_sec_run = self._run_github_review(
            med_files,
            env={"PR_REVIEW_GEMINI_API_KEY": "k"},
            gemini_result=clean_review,
            wait_codex=1,
            issue_comments_sequence=[sec_running],
            monotonic_sequence=[0.0, 0.0, 100.0],
        )
        self.assertFalse(act_sec_run["merged"])

        act_sec_find = self._run_github_review(
            med_files,
            env={"PR_REVIEW_GEMINI_API_KEY": "k"},
            gemini_result=clean_review,
            wait_codex=1,
            issue_comments_sequence=[sec_findings],
            monotonic_sequence=[0.0],
        )
        self.assertFalse(act_sec_find["merged"])

        # wait_codex=0 STILL enforces the Codex gate unconditionally
        for comments in ([], running, findings):
            act_nowait = self._run_github_review(
                med_files,
                env={"PR_REVIEW_GEMINI_API_KEY": "k"},
                gemini_result=clean_review,
                wait_codex=0,
                issue_comments_sequence=[comments],
                monotonic_sequence=[0.0],
            )
            self.assertFalse(act_nowait["merged"])

        # malformed non-dict JSON structures fail closed as "error"
        for bad_json in ('[]', '{"code_review": "bad"}', '{"code_review": {"commit_sha": "head222", "status": "completed", "has_any_findings": false, "has_unresolved_findings": false}, "security_review": []}'):
            bad_comment = [{"user": {"login": review.CODEX_LOGIN}, "body": f"<!-- codex-review-state:v1 {bad_json} -->"}]
            with patch.object(review, "gh", return_value=bad_comment):
                self.assertEqual(review.codex_review_status("o/r", 42, "head222"), "error")

        # multi-line JSON inside codex-review-state:v1 parses cleanly (re.DOTALL)
        multiline_state = json.dumps({
            "code_review": {
                "commit_sha": "head222", "status": "completed",
                "has_any_findings": False, "has_unresolved_findings": False,
            },
            "security_review": None,
        }, indent=2)
        multiline_comment = [{"user": {"login": review.CODEX_LOGIN}, "body": f"<!-- codex-review-state:v1\n{multiline_state}\n-->"}]
        with patch.object(review, "gh", return_value=multiline_comment):
            self.assertEqual(review.codex_review_status("o/r", 42, "head222"), "passed")

        # PR head SHA changing during Codex polling exits early without sleeping or merging
        base_pr = {
            "number": 42, "title": "Test PR", "body": "Body", "state": "open", "draft": False,
            "changed_files": 1, "base": {"ref": "main", "sha": "base111"},
            "head": {"ref": "feat/test", "sha": "head222"}, "labels": [],
        }
        moved_pr = {**base_pr, "head": {"ref": "feat/test", "sha": "newhead999"}}
        act_changed = self._run_github_review(
            med_files,
            env={"PR_REVIEW_GEMINI_API_KEY": "k"},
            gemini_result=clean_review,
            wait_codex=1,
            issue_comments_sequence=[running],
            pr_sequence=[base_pr, base_pr, moved_pr],
            monotonic_sequence=[0.0, 0.0, 10.0],
        )
        self.assertFalse(act_changed["merged"])
        self.assertEqual(act_changed["sleeps"], 0)


if __name__ == "__main__":
    unittest.main()
