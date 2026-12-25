# 0127 Unfinished forms become leads (REQ-045, Dec 25 2026)

- New table `app.lead_capture`: the contact typed into a quote, contact, partner, print shop or checkout form that was not sent. Row level security on, no grants.
- From the kit (0.68.1, `sql/leads.sql.tmpl`): `lead_typed`, `lead_form_done`, `lead_forget`, `lead_follow` (every 5 minutes) and `lead_typed_of`. Left out: the phone box, and taking, giving back and outcomes of a lead, which this portal has its own way for. Changed: a paid order wins only a lead made of an unfinished form, never a sent request or an application; a form sent in one browser leaves a lead that another browser also left; a person who wrote another way since has one lead.
- After 10 minutes a lead (`source` is `unfinished_form`), after 30 more a To do for Sales. It raises no "nobody took this lead" alert and sends no email. The minutes, the days and the switch are in Settings, lead.
- `lead_create`: a sent form takes over the unfinished lead of the same person and counts as new, with its emails and alert.
- `lead_json`, `lead_heat`, `dash_leads`: the lead says that it is an unfinished form.
- A request sent in a print shop's store never takes over an unfinished lead of Zillions.
- `_agent_work`: the AI agents leave unfinished forms to a person.
- `glance_phone_put`: a person keeps ten phones (kit 0.68.0).
- Test: `db/tests/99_unfinished_forms.sql`.
- Rollback: set `capture_on` to 0 in Settings, lead. The previous site works with this schema.
