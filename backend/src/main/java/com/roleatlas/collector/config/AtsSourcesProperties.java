package com.roleatlas.collector.config;

import com.roleatlas.common.AtsType;
import com.roleatlas.common.CompanyType;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@ConfigurationProperties(prefix = "roleatlas.ats")
public record AtsSourcesProperties(
        Boolean syncOnStartup,
        List<SourceEntry> sources
) {
    public AtsSourcesProperties {
        if (syncOnStartup == null) {
            syncOnStartup = Boolean.TRUE;
        }
        if (sources == null) {
            sources = List.of();
        }
    }

    public boolean isSyncOnStartup() {
        return Boolean.TRUE.equals(syncOnStartup);
    }

    public record SourceEntry(
            AtsType atsType,
            String boardToken,
            String companyName,
            CompanyType companyType,
            Boolean quoteStorageAllowed,
            Boolean enabled
    ) {
        public SourceEntry {
            if (companyType == null) {
                companyType = CompanyType.PRIVATE_PUBLIC_ATS;
            }
            if (quoteStorageAllowed == null) {
                quoteStorageAllowed = Boolean.FALSE;
            }
            if (enabled == null) {
                enabled = Boolean.TRUE;
            }
        }
    }
}
