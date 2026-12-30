import React from "react";
import { Box, Text, type DOMElement } from "ink";
import { monoSanitize } from "../core/frontend-modes.ts";
import {
  formatGridTable,
  formatOsc8Link,
  parseInlineMarkdown,
  parseMarkdown,
  renderMermaidDiagram,
  renderUnicodeMath,
  tokenizeCodeLine,
  type SyntaxTokenKind,
} from "../core/markdown-parser.ts";
import { displayWidth, fitDisplayWidth } from "../core/text-width.ts";

export interface MarkdownViewProps {
  content: string;
  maxWidth: number;
  theme: Record<string, any>;
  mono?: boolean;
  codeBlockStartIndex?: number;
  hoveredCodeIndex?: number | null;
  highlightQuery?: string;
  onBlockRef?: (blockIdx: number, el: DOMElement | null) => void;
}

export interface HighlightBaseProps {
  color?: string;
  backgroundColor?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

/**
 * Render text with case-insensitive match highlighting for Ctrl+F / `/find`.
 * Pure ASCII inverse highlight in `--mono`; accent background highlight in color mode.
 */
export function renderHighlightedSegments(
  text: string,
  query: string | undefined,
  baseProps: HighlightBaseProps,
  highlightStyle: { fg: string; bg: string },
  mono: boolean,
): React.ReactNode {
  const safeText = mono ? monoSanitize(text) : text;
  const trimmed = query?.trim() ?? "";
  if (!trimmed) {
    return (
      <Text
        color={mono ? undefined : baseProps.color}
        backgroundColor={mono ? undefined : baseProps.backgroundColor}
        bold={baseProps.bold}
        italic={mono ? false : baseProps.italic}
        underline={mono ? false : baseProps.underline}
      >
        {safeText}
      </Text>
    );
  }
  const needle = trimmed.toLowerCase();
  const lower = safeText.toLowerCase();
  if (!lower.includes(needle)) {
    return (
      <Text
        color={mono ? undefined : baseProps.color}
        backgroundColor={mono ? undefined : baseProps.backgroundColor}
        bold={baseProps.bold}
        italic={mono ? false : baseProps.italic}
        underline={mono ? false : baseProps.underline}
      >
        {safeText}
      </Text>
    );
  }

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  let partIdx = 0;
  while (cursor < safeText.length) {
    const found = lower.indexOf(needle, cursor);
    if (found === -1) {
      nodes.push(
        <Text
          key={partIdx++}
          color={mono ? undefined : baseProps.color}
          backgroundColor={mono ? undefined : baseProps.backgroundColor}
          bold={baseProps.bold}
          italic={mono ? false : baseProps.italic}
          underline={mono ? false : baseProps.underline}
        >
          {safeText.slice(cursor)}
        </Text>,
      );
      break;
    }
    if (found > cursor) {
      nodes.push(
        <Text
          key={partIdx++}
          color={mono ? undefined : baseProps.color}
          backgroundColor={mono ? undefined : baseProps.backgroundColor}
          bold={baseProps.bold}
          italic={mono ? false : baseProps.italic}
          underline={mono ? false : baseProps.underline}
        >
          {safeText.slice(cursor, found)}
        </Text>,
      );
    }
    nodes.push(
      <Text
        key={partIdx++}
        color={mono ? undefined : highlightStyle.fg}
        backgroundColor={mono ? undefined : highlightStyle.bg}
        bold
        inverse={mono}
      >
        {safeText.slice(found, found + needle.length)}
      </Text>,
    );
    cursor = found + needle.length;
  }
  return <>{nodes}</>;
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

function renderInlineText(
  text: string,
  theme: Record<string, any>,
  mono: boolean,
  highlightQuery?: string,
): React.ReactNode {
  const highlightStyle = {
    fg: theme.background.base as string,
    bg: (theme.hue.orange["400"] ?? theme.hue.blue["400"]) as string,
  };
  const segments = parseInlineMarkdown(text);
  return segments.map((seg, idx) => {
    if (seg.kind === "code") {
      const codeText = mono ? monoSanitize(seg.text) : seg.text;
      return (
        <React.Fragment key={idx}>
          {renderHighlightedSegments(
            ` ${codeText} `,
            highlightQuery,
            {
              color: theme.markdown?.code ?? theme.hue.green["400"],
              backgroundColor: theme.background.raised.base,
            },
            highlightStyle,
            mono,
          )}
        </React.Fragment>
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
    if (seg.kind === "math") {
      const renderedMath = renderUnicodeMath(seg.text, mono);
      return (
        <React.Fragment key={idx}>
          {renderHighlightedSegments(
            renderedMath,
            highlightQuery,
            {
              color: theme.markdown?.code ?? theme.hue.blue["300"],
              italic: true,
            },
            highlightStyle,
            mono,
          )}
        </React.Fragment>
      );
    }
    if (seg.kind === "bold") {
      return (
        <React.Fragment key={idx}>
          {renderHighlightedSegments(
            seg.text,
            highlightQuery,
            {
              color: theme.markdown?.strong ?? theme.text.base,
              bold: true,
            },
            highlightStyle,
            mono,
          )}
        </React.Fragment>
      );
    }
    if (seg.kind === "italic") {
      return (
        <React.Fragment key={idx}>
          {renderHighlightedSegments(
            seg.text,
            highlightQuery,
            {
              color: theme.markdown?.emphasis ?? theme.text.base,
              italic: true,
            },
            highlightStyle,
            mono,
          )}
        </React.Fragment>
      );
    }
    return (
      <React.Fragment key={idx}>
        {renderHighlightedSegments(
          seg.text,
          highlightQuery,
          { color: theme.markdown?.text ?? theme.text.base },
          highlightStyle,
          mono,
        )}
      </React.Fragment>
    );
  });
}

export function MarkdownView({
  content,
  maxWidth,
  theme,
  mono = false,
  codeBlockStartIndex = 1,
  hoveredCodeIndex = null,
  highlightQuery,
  onBlockRef,
}: MarkdownViewProps) {
  const safeWidth = Math.max(1, maxWidth);
  const blocks = parseMarkdown(content);
  const highlightStyle = {
    fg: theme.background.base as string,
    bg: (theme.hue.orange["400"] ?? theme.hue.blue["400"]) as string,
  };
  let codeCounter = codeBlockStartIndex;

  return (
    <Box flexDirection="column" gap={0}>
      {blocks.map((block, bIdx) => {
        const refCallback = onBlockRef ? (el: DOMElement | null) => onBlockRef(bIdx, el) : undefined;
        if (block.type === "heading") {
          const prefix = "#".repeat(Math.min(3, block.level)) + " ";
          return (
            <Box key={bIdx} ref={refCallback} marginTop={bIdx > 0 ? 1 : 0}>
              <Text wrap="wrap">
                {renderHighlightedSegments(
                  `${prefix}${block.text}`,
                  highlightQuery,
                  {
                    color: theme.markdown?.heading ?? theme.hue.purple["400"],
                    bold: true,
                  },
                  highlightStyle,
                  mono,
                )}
              </Text>
            </Box>
          );
        }

        if (block.type === "hr") {
          const ch = mono ? "-" : "\u2500";
          return (
            <Box key={bIdx} ref={refCallback} marginY={0}>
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
              ref={refCallback}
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
                <Text key={lIdx} wrap="wrap">
                  {renderHighlightedSegments(
                    line,
                    highlightQuery,
                    { color: theme.text.muted, italic: true },
                    highlightStyle,
                    mono,
                  )}
                </Text>
              ))}
            </Box>
          );
        }

        if (block.type === "math") {
          const mathBg = mono ? undefined : theme.background.raised.base;
          const mathPadX = safeWidth >= 8 ? 2 : safeWidth >= 4 ? 1 : 0;
          return (
            <Box
              key={bIdx}
              ref={refCallback}
              flexDirection="column"
              backgroundColor={mathBg}
              paddingX={mathPadX}
              marginY={0}
              width={safeWidth}
              overflow="hidden"
            >
              {block.lines.map((line, lIdx) => (
                <Text key={lIdx} backgroundColor={mathBg} wrap="wrap">
                  {renderHighlightedSegments(
                    renderUnicodeMath(line, mono),
                    highlightQuery,
                    { color: theme.markdown?.code ?? theme.hue.blue["300"], backgroundColor: mathBg, italic: true },
                    highlightStyle,
                    mono,
                  )}
                </Text>
              ))}
            </Box>
          );
        }

        if (block.type === "code") {
          const codeBg = mono ? undefined : theme.background.raised.base;
          const myCodeIdx = codeCounter++;
          const isHovered = hoveredCodeIndex === myCodeIdx;
          const isMermaid = block.lang.toLowerCase() === "mermaid";
          const codePadX = safeWidth >= 6 ? 1 : 0;
          const codeInnerW = Math.max(1, safeWidth - codePadX * 2);
          const mermaidLines = isMermaid
            ? renderMermaidDiagram(block.lines, codeInnerW, mono)
            : null;
          const langLabel = block.lang
            ? mono
              ? mermaidLines
                ? `[${monoSanitize(block.lang)} (diagram)]`
                : `[${monoSanitize(block.lang)}]`
              : mermaidLines
                ? `${block.lang} (diagram)`
                : block.lang
            : mono
              ? "[code]"
              : "code";
          const copyBadge = `[#${myCodeIdx} copy]`;
          const copyBadgeW = displayWidth(copyBadge);
          const showLangInHeader = codeInnerW >= copyBadgeW + 2;
          const fittedLangLabel = showLangInHeader
            ? fitDisplayWidth(langLabel, Math.max(1, codeInnerW - copyBadgeW - 1), mono ? "." : "\u2026")
            : "";
          const fittedCopyBadge =
            codeInnerW >= copyBadgeW ? copyBadge : fitDisplayWidth(copyBadge, codeInnerW, "");
          const needle = highlightQuery?.trim().toLowerCase() ?? "";
          return (
            <Box
              key={bIdx}
              ref={refCallback}
              flexDirection="column"
              backgroundColor={codeBg}
              paddingX={codePadX}
              marginY={0}
              width={safeWidth}
              overflow="hidden"
            >
              <Box flexDirection="row" justifyContent="space-between" height={1} overflow="hidden">
                {showLangInHeader ? (
                  <Text color={mono ? undefined : theme.text.muted} backgroundColor={codeBg} wrap="truncate-end">
                    {fittedLangLabel}
                  </Text>
                ) : null}
                <Text
                  color={mono ? undefined : isHovered ? theme.hue.blue["400"] : theme.text.muted}
                  backgroundColor={codeBg}
                  bold={isHovered}
                  inverse={mono && isHovered}
                  wrap="truncate-end"
                >
                  {fittedCopyBadge}
                </Text>
              </Box>
              {mermaidLines ? (
                mermaidLines.map((mLine, mIdx) => (
                  <Text key={mIdx} backgroundColor={codeBg} wrap="truncate-end">
                    {renderHighlightedSegments(
                      mLine,
                      highlightQuery,
                      { color: theme.markdown?.linkText ?? theme.hue.blue["300"], backgroundColor: codeBg },
                      highlightStyle,
                      mono,
                    )}
                  </Text>
                ))
              ) : (
                block.lines.map((line, lIdx) => {
                  const noTabs = line.replace(/\t/g, "  ");
                  const safeLine = mono ? monoSanitize(noTabs) : noTabs;
                  if (needle && safeLine.toLowerCase().includes(needle)) {
                    return (
                      <Text key={lIdx} backgroundColor={codeBg} wrap="truncate-end">
                        {renderHighlightedSegments(
                          safeLine,
                          highlightQuery,
                          { color: theme.markdown?.codeBlock ?? theme.text.base, backgroundColor: codeBg },
                          highlightStyle,
                          mono,
                        )}
                      </Text>
                    );
                  }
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
                })
              )}
            </Box>
          );
        }

        if (block.type === "table") {
          const rendered = formatGridTable(block.headers, block.rows, safeWidth, mono);
          return (
            <Box key={bIdx} ref={refCallback} flexDirection="column">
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
            <Box key={bIdx} ref={refCallback} flexDirection="column">
              {block.items.map((item, iIdx) => {
                const marker = block.ordered ? `${iIdx + 1}. ` : mono ? "- " : "\u2022 ";
                const markerColor = block.ordered
                  ? theme.markdown?.listEnumeration ?? theme.hue.blue["300"]
                  : theme.markdown?.listItem ?? theme.hue.orange["400"];
                return (
                  <Box key={iIdx} flexDirection="row">
                    <Box flexShrink={0}>
                      <Text color={mono ? undefined : markerColor}>{marker}</Text>
                    </Box>
                    <Text wrap="wrap">{renderInlineText(item, theme, mono, highlightQuery)}</Text>
                  </Box>
                );
              })}
            </Box>
          );
        }

        return (
          <Box key={bIdx} ref={refCallback}>
            <Text wrap="wrap">{renderInlineText(block.text, theme, mono, highlightQuery)}</Text>
          </Box>
        );
      })}
    </Box>
  );
}
