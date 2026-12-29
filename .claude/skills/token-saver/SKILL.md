---
name: token-saver
description: Reduce token use and make a plan's limits last longer, without losing quality. Use when the user wants to save tokens, spend less, asks why their usage is high or their limit was reached, asks how full a chat is, says a chat is long or slow, asks for "short answers" or "eco mode", or wants a summary to continue in a new chat.
---

# Token saver

Tokens are the pieces of text the AI reads and writes. With every message, the AI reads
the whole chat again, so **long chats cost the most**, not long questions.

## When this skill is on

Work this way until the user says to stop:

1. **Answer first, briefly.** No introduction, no repeating the question, no closing
   summary. Give detail when asked.
2. **Read only what is needed.** Search before opening a file; open the part, not the
   whole. Do not read the same thing twice.
3. **Keep tool output small.** Filter, count or limit results before they reach the
   chat. Group independent steps together.
4. **Change, do not rewrite.** Edit the lines concerned instead of printing a whole
   file or document again.
5. **Do not start subagents** or broad research unless the user agrees; they use many
   tokens of their own.
6. **Ask one short question** when a wrong guess would mean redoing large work.

Never save tokens by skipping a needed check, test, safety warning or approval, by
hiding a problem, or by guessing. A wrong answer done twice costs more.

## Advise the user

Give only the one or two tips that fit what they are doing:

- **New subject, new chat.** The biggest saving for most people.
- **Same subject, long chat:** in Claude Code, `/compact` shortens it. Elsewhere, use
  the handover note below.
- **One complete message** beats five small ones: goal, details, format, length.
- **Send the useful part** of a document or screenshot, not all of it.
- **Use a smaller model** for simple work, and the strongest one for hard work.
- **Turn off connectors and skills** that are never used; their descriptions take
  space in every chat.

## Handover note

When the chat is long or the user wants to move, write this in under 200 words:

```
**Goal:**
**Done:** results, with file names or links
**Decisions:** what was chosen, and why
**Still to do:**
**My preferences:**
```

Leave out passwords, codes and private details that are not needed. Tell the user to
paste it as the first message of a new chat.

## When asked about usage

Use real figures from the app: `/context` and `/usage` in Claude Code, the usage page
in settings, or the token bar if it is on. In Claude Code, the last usage
record in the session's log also gives the chat's size. If no figure is available, say so. Never
invent a number or promise an exact saving.
