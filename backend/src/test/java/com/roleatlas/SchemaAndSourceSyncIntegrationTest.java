package com.roleatlas;

import com.roleatlas.collector.service.AtsSourceSyncService;
import com.roleatlas.common.AtsType;
import com.roleatlas.posting.domain.AtsCompanySource;
import com.roleatlas.posting.domain.SkillAlias;
import com.roleatlas.posting.repository.AtsCompanySourceRepository;
import com.roleatlas.posting.repository.SkillAliasRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
class SchemaAndSourceSyncIntegrationTest extends PostgresIntegrationTestBase {

    @Autowired
    private AtsCompanySourceRepository atsCompanySourceRepository;

    @Autowired
    private AtsSourceSyncService atsSourceSyncService;

    @Autowired
    private SkillAliasRepository skillAliasRepository;

    @Test
    void startupSyncPopulates26VerifiedAtsSourcesIdempotently() {
        List<AtsCompanySource> sources = atsCompanySourceRepository.findAll();

        assertThat(sources).hasSize(26);
        assertThat(sources).allSatisfy(source -> {
            assertThat(source.isEnabled()).isTrue();
            assertThat(source.isQuoteStorageAllowed()).isFalse();
        });

        Map<AtsType, Long> countsByType = sources.stream()
                .collect(Collectors.groupingBy(AtsCompanySource::getAtsType, Collectors.counting()));
        assertThat(countsByType.get(AtsType.GREENHOUSE)).isEqualTo(14L);
        assertThat(countsByType.get(AtsType.LEVER)).isEqualTo(4L);
        assertThat(countsByType.get(AtsType.ASHBY)).isEqualTo(8L);

        // Idempotent re-sync must not create duplicates
        int synced = atsSourceSyncService.syncFromConfiguration();
        assertThat(synced).isEqualTo(26);
        assertThat(atsCompanySourceRepository.count()).isEqualTo(26L);
    }

    @Test
    @Transactional(readOnly = true)
    void flywaySeedLoadsCanonicalSkillsAndAliasesRespectingInt006() {
        SkillAlias reactJs = skillAliasRepository.findById("react.js").orElseThrow();
        SkillAlias reactjs = skillAliasRepository.findById("reactjs").orElseThrow();
        SkillAlias nextJs = skillAliasRepository.findById("next.js").orElseThrow();
        SkillAlias aws = skillAliasRepository.findById("aws").orElseThrow();
        SkillAlias ec2 = skillAliasRepository.findById("ec2").orElseThrow();
        SkillAlias springBoot = skillAliasRepository.findById("spring boot").orElseThrow();
        SkillAlias java17 = skillAliasRepository.findById("java 17").orElseThrow();

        assertThat(reactJs.getSkill().getId()).isEqualTo(reactjs.getSkill().getId());
        assertThat(nextJs.getSkill().getId()).isNotEqualTo(reactJs.getSkill().getId());
        assertThat(ec2.getSkill().getId()).isNotEqualTo(aws.getSkill().getId());
        assertThat(springBoot.getSkill().getCanonicalName()).isEqualTo("Spring");
        assertThat(java17.getSkill().getCanonicalName()).isEqualTo("Java");
    }
}
