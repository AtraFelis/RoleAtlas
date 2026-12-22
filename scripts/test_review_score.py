"""Regression tests for RoleAtlas risk-scoring rules in .github/pr-review-lite/review.py."""
from importlib.util import module_from_spec, spec_from_file_location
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

    def test_ci_status_requires_both_required_checks(self):
        def mock_gh(runs, combined="success", total=0):
            def fake(endpoint, *, paginate=False, method="GET", data=None):
                if endpoint.endswith("/status"):
                    return {"state": combined, "total_count": total}
                return runs
            return fake

        both_ok = [
            {"name": "RoleAtlas verification", "status": "completed", "conclusion": "success"},
            {"name": "Backend verification", "status": "completed", "conclusion": "success"},
        ]
        only_docs_ok = [
            {"name": "RoleAtlas verification", "status": "completed", "conclusion": "success"},
        ]
        backend_skipped = [
            {"name": "RoleAtlas verification", "status": "completed", "conclusion": "success"},
            {"name": "Backend verification", "status": "completed", "conclusion": "skipped"},
        ]
        backend_failed = [
            {"name": "RoleAtlas verification", "status": "completed", "conclusion": "success"},
            {"name": "Backend verification", "status": "completed", "conclusion": "failure"},
        ]
        with patch.object(review, "gh", side_effect=mock_gh(only_docs_ok)):
            self.assertEqual(review.ci_status("o/r", "sha"), "pending")
        with patch.object(review, "gh", side_effect=mock_gh(backend_skipped)):
            self.assertEqual(review.ci_status("o/r", "sha"), "failed")
        with patch.object(review, "gh", side_effect=mock_gh(backend_failed)):
            self.assertEqual(review.ci_status("o/r", "sha"), "failed")
        with patch.object(review, "gh", side_effect=mock_gh(both_ok)):
            self.assertEqual(review.ci_status("o/r", "sha"), "passed")


if __name__ == "__main__":
    unittest.main()
