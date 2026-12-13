# MCP Contact Center Read-only Queue Tool

## Contract

OpsCore MCP exposes `list_contact_center_handoffs` as a read-only tool for the authenticated tenant.

- Required authorization: the caller's existing read scope.
- Inputs: status (`open` by default, or `all`) and limit (default 50, maximum 100).
- Source of truth: the existing `ai-contact-center.listHandoffs(db, ctx, filters)` service.
- Tenant scope: the authenticated request context is passed unchanged to the service; callers cannot supply an organization or tenant identifier.
- Output: handoff ID, conversation ID, reason code, priority, status, assignment, timestamps, channel, language, and first-response SLA metadata.
- Privacy boundary: transcript text, customer profile identifiers, and free-form reason details are deliberately omitted.
- No side effects: the tool cannot claim, reassign, reply to, resolve, message, or otherwise mutate a handoff.

Unsupported filters and unknown arguments fail before the contact-center service is called. The tool is an operational queue view, not proof of live telephony connectivity or external channel delivery.

## Acceptance

`backend/test/mcp-server.test.js` verifies tenant-context propagation, bounded filters, read-scope authorization, privacy projection, and rejection of unsupported status values before data access. Existing contact-center service tests remain the source of truth for handoff query semantics and tenant isolation.
