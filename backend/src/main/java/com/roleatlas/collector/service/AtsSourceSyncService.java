package com.roleatlas.collector.service;

import com.roleatlas.collector.config.AtsSourcesProperties;
import com.roleatlas.posting.domain.AtsCompanySource;
import com.roleatlas.posting.repository.AtsCompanySourceRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;

@Service
@Order(1)
public class AtsSourceSyncService implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AtsSourceSyncService.class);

    private final AtsSourcesProperties properties;
    private final AtsCompanySourceRepository repository;
    private final Clock clock;

    public AtsSourceSyncService(
            AtsSourcesProperties properties,
            AtsCompanySourceRepository repository,
            Clock clock
    ) {
        this.properties = properties;
        this.repository = repository;
        this.clock = clock;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!properties.isSyncOnStartup()) {
            return;
        }
        int synced = syncFromConfiguration();
        log.info("Synchronized {} ATS company sources from configuration.", synced);
    }

    @Transactional
    public int syncFromConfiguration() {
        Instant now = clock.instant();
        int count = 0;
        for (AtsSourcesProperties.SourceEntry entry : properties.sources()) {
            if (entry == null || entry.atsType() == null || entry.boardToken() == null || entry.boardToken().isBlank()) {
                continue;
            }
            String token = entry.boardToken().trim();
            String companyName = entry.companyName() == null ? token : entry.companyName().trim();
            Optional<AtsCompanySource> existing = repository.findByAtsTypeAndBoardToken(entry.atsType(), token);
            if (existing.isPresent()) {
                AtsCompanySource entity = existing.get();
                entity.syncFromConfig(
                        companyName,
                        entry.companyType(),
                        Boolean.TRUE.equals(entry.quoteStorageAllowed()),
                        Boolean.TRUE.equals(entry.enabled()),
                        now
                );
                repository.save(entity);
            } else {
                AtsCompanySource created = new AtsCompanySource(
                        entry.atsType(),
                        token,
                        companyName,
                        entry.companyType(),
                        Boolean.TRUE.equals(entry.quoteStorageAllowed()),
                        Boolean.TRUE.equals(entry.enabled()),
                        now
                );
                repository.save(created);
            }
            count++;
        }
        return count;
    }
}
