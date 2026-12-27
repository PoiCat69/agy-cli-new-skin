import React from "react";
import { Box, Text } from "ink";
import { monoSanitize } from "../core/frontend-modes.ts";
import {
  formatGridTable,
  formatOsc8Link,
  parseInlineMarkdown,
  parseMarkdown,
  tokenizeCodeLine,
  type SyntaxTokenKind,
} from "../core/markdown-parser.ts";

export interface MarkdownViewProps {
  content: string;
  maxWidth: number;
  theme: Record<string, any>;
  mono?: boolean;
}

function syntaxColorFor(kind: SyntaxTokenKind, theme: Record<string, any>): string {
  const syn = theme.syntax ?? {};
  switch (kind) {
    case "comment":
      return syn.comment ?? theme.text.muted;
    case "keyword":
      return syn.keyword ?? theme.hue.purple["400"];
    case "string":
      return syn.string ?? theme.hue.green["400"];
    case "number":
      return syn.number ?? theme.hue.orange["400"];
    case "type":
      return syn.type ?? theme.hue.orange["400"];
    case "function":
      return syn.function ?? theme.hue.blue["400"];
    case "operator":
      return syn.operator ?? theme.hue.blue["200"];
    case "punctuation":
      return syn.punctuation ?? theme.text.base;
    default:
      return theme.markdown?.codeBlock ?? theme.text.base;
  }
}

function renderInlineText(text: string, theme: Record<string, any>, mono: boolean): React.ReactNode {
  const segments = parseInlineMarkdown(text);
  return segments.map((seg, idx) => {
    if (seg.kind === "code") {
      const codeText = mono ? monoSanitize(seg.text) : seg.text;
      return (
        <Text
          key={idx}
          color={mono ? undefined : theme.markdown?.code ?? theme.hue.green["400"]}
          backgroundColor={mono ? undefined : theme.background.raised.base}
        >
          {` ${codeText} `}
        </Text>
      );
    }
    if (seg.kind === "link") {
      const rendered = formatOsc8Link(seg.label, seg.url, mono);
      return (
        <Text
          key={idx}
          color={mono ? undefined : theme.markdown?.link ?? theme.hue.blue["400"]}
          underline={!mono}
        >
          {rendered}
        </Text>
      );
    }
    if (seg.kind === "bold") {
      return (
        <Text key={idx} color={mono ? undefined : theme.markdown?.strong ?? theme.text.base} bold>
          {mono ? monoSanitize(seg.text) : seg.text}
        </Text>
      );
    }
    if (seg.kind === "italic") {
      return (
        <Text key={idx} color={mono ? undefined : theme.markdown?.emphasis ?? theme.text.base} italic={!mono}>
          {mono ? monoSanitize(seg.text) : seg.text}
        </Text>
      );
    }
    return (
      <Text key={idx} color={mono ? undefined : theme.markdown?.text ?? theme.text.base}>
        {mono ? monoSanitize(seg.text) : seg.text}
      </Text>
    );
  });
}

export function MarkdownView({ content, maxWidth, theme, mono = false }: MarkdownViewProps) {
  const safeWidth = Math.max(16, maxWidth);
  const blocks = parseMarkdown(content);

  return (
    <Box flexDirection="column" gap={0}>
      {blocks.map((block, bIdx) => {
        if (block.type === "heading") {
          const prefix = "#".repeat(Math.min(3, block.level)) + " ";
          return (
            <Box key={bIdx} marginTop={bIdx > 0 ? 1 : 0}>
              <Text color={mono ? undefined : theme.markdown?.heading ?? theme.hue.purple["400"]} bold>
                {mono ? monoSanitize(`${prefix}${block.text}`) : `${prefix}${block.text}`}
              </Text>
            </Box>
          );
        }

        if (block.type === "hr") {
          const ch = mono ? "-" : "\u2500";
          return (
            <Box key={bIdx} marginY={0}>
              <Text color={mono ? undefined : theme.markdown?.horizontalRule ?? theme.text.muted}>
                {ch.repeat(Math.min(safeWidth, 64))}
              </Text>
            </Box>
          );
        }

        if (block.type === "blockquote") {
          return (
            <Box
              key={bIdx}
              flexDirection="column"
              paddingLeft={1}
              borderStyle={{
                topLeft: "",
                topRight: "",
                bottomLeft: "",
                bottomRight: "",
                top: "",
                bottom: "",
                left: mono ? "|" : "\u2503",
                right: "",
              }}
              borderLeft
              borderRight={false}
              borderTop={false}
              borderBottom={false}
              borderLeftColor={mono ? undefined : theme.markdown?.blockQuote ?? theme.hue.orange["400"]}
            >
              {block.lines.map((line, lIdx) => (
                <Text key={lIdx} color={mono ? undefined : theme.text.muted} italic={!mono}>
                  {mono ? monoSanitize(line) : line}
                </Text>
              ))}
            </Box>
          );
        }

        if (block.type === "code") {
          const codeBg = mono ? undefined : theme.background.raised.base;
          return (
            <Box
              key={bIdx}
              flexDirection="column"
              backgroundColor={codeBg}
              paddingX={1}
              marginY={0}
              width={safeWidth}
            >
              {block.lang ? (
                <Text color={mono ? undefined : theme.text.muted}>
                  {mono ? `[${block.lang}]` : block.lang}
                </Text>
              ) : null}
              {block.lines.map((line, lIdx) => {
                const safeLine = mono ? monoSanitize(line) : line;
                if (mono) {
                  return (
                    <Text key={lIdx} wrap="truncate-end">
                      {safeLine}
                    </Text>
                  );
                }
                const tokens = tokenizeCodeLine(safeLine, block.lang);
                return (
                  <Text key={lIdx} backgroundColor={codeBg} wrap="truncate-end">
                    {tokens.map((tok, tIdx) => (
                      <Text key={tIdx} color={syntaxColorFor(tok.kind, theme)} backgroundColor={codeBg}>
                        {tok.text}
                      </Text>
                    ))}
                  </Text>
                );
              })}
            </Box>
          );
        }

        if (block.type === "table") {
          const rendered = formatGridTable(block.headers, block.rows, safeWidth, mono);
          return (
            <Box key={bIdx} flexDirection="column">
              {rendered.map((rowLine, rIdx) => (
                <Text
                  key={rIdx}
                  color={mono ? undefined : rIdx === 1 ? theme.text.base : theme.text.muted}
                  bold={rIdx === 1}
                >
                  {mono ? monoSanitize(rowLine) : rowLine}
                </Text>
              ))}
            </Box>
          );
        }

        if (block.type === "list") {
          return (
            <Box key={bIdx} flexDirection="column">
              {block.items.map((item, iIdx) => {
                const marker = block.ordered ? `${iIdx + 1}. ` : mono ? "- " : "\u2022 ";
                const markerColor = block.ordered
                  ? theme.markdown?.listEnumeration ?? theme.hue.blue["300"]
                  : theme.markdown?.listItem ?? theme.hue.orange["400"];
                return (
                  <Box key={iIdx} flexDirection="row">
                    <Text color={mono ? undefined : markerColor}>{marker}</Text>
                    <Text wrap="wrap">{renderInlineText(item, theme, mono)}</Text>
                  </Box>
                );
              })}
            </Box>
          );
        }

        return (
          <Box key={bIdx}>
            <Text wrap="wrap">{renderInlineText(block.text, theme, mono)}</Text>
          </Box>
        );
      })}
    </Box>
  );
}
