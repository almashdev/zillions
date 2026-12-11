# 0079 applicant email class

REQ-094. The confirmation email to a person who applied for a role in the app (`applicant_application_received`) is a
transactional message to someone who is not a customer, a shop or staff. `app.notify_class` now puts it on the locked legal
topic, like terms notices, so the catalogue test finds a topic for every template. Backward compatible: only a new case.
