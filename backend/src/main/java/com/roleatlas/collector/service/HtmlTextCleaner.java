package com.roleatlas.collector.service;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.parser.Parser;
import org.springframework.stereotype.Service;

import java.util.regex.Pattern;

@Service
public class HtmlTextCleaner {

    private static final Pattern ENCODED_HTML_TAG = Pattern.compile("&lt;/?[a-zA-Z][^&]*&gt;");
    private static final Pattern MULTI_SPACES = Pattern.compile("[ \\t\\u00A0]+");
    private static final Pattern MULTI_NEWLINES = Pattern.compile("\\n{2,}");

    public String clean(String raw, boolean isHtml) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        if (!isHtml) {
            return normalizePlainText(raw);
        }

        String html = raw;
        if (ENCODED_HTML_TAG.matcher(html).find()) {
            html = Parser.unescapeEntities(html, false);
        }

        Document document = Jsoup.parseBodyFragment(html);
        document.outputSettings(new Document.OutputSettings().prettyPrint(false));

        // Remove non-content elements
        document.select("script, style, noscript").remove();

        // Preserve structural line breaks before extracting text
        for (Element br : document.select("br")) {
            br.after("\\n");
        }
        for (Element li : document.select("li")) {
            li.prepend("\\n- ");
            li.append("\\n");
        }
        for (Element block : document.select("p, div, h1, h2, h3, h4, h5, h6, tr, section, article")) {
            block.prepend("\\n");
            block.append("\\n");
        }

        String text = document.body().wholeText();
        text = text.replace("\\n", "\n");
        return normalizePlainText(text);
    }

    public String normalizePlainText(String text) {
        if (text == null || text.isBlank()) {
            return "";
        }
        String normalized = text.replace("\r\n", "\n").replace('\r', '\n');
        String[] lines = normalized.split("\n");
        StringBuilder sb = new StringBuilder(normalized.length());
        for (String line : lines) {
            String collapsed = MULTI_SPACES.matcher(line).replaceAll(" ").trim();
            if (!collapsed.isEmpty()) {
                if (!sb.isEmpty()) {
                    sb.append('\n');
                }
                sb.append(collapsed);
            }
        }
        return MULTI_NEWLINES.matcher(sb.toString()).replaceAll("\n").trim();
    }
}
