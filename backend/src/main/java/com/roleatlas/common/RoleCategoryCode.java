package com.roleatlas.common;

public enum RoleCategoryCode {
    BACKEND("백엔드"),
    FRONTEND("프런트엔드"),
    FULLSTACK("풀스택"),
    MOBILE("모바일"),
    DATA_AI_ML("데이터 · AI/ML"),
    DEVOPS_INFRA("데브옵스 · 인프라"),
    SECURITY("보안"),
    QA_TEST("QA · 테스트"),
    EMBEDDED_GAME("임베디드 · 게임"),
    OTHER("기타/미분류");

    private final String displayName;

    RoleCategoryCode(String displayName) {
        this.displayName = displayName;
    }

    public String getDisplayName() {
        return displayName;
    }
}
