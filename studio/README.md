# Arvista Web Studio

A public sales site and enquiry intake for ARVISTANOVA PRIVATE LIMITED.
Build with Node 22 or later by running `node build.mjs`. The build produces a
Cloudflare Worker module at `dist/server/index.js`. Bind a D1 database as `DB`
and apply `drizzle/0000_leads.sql`. The ChatGPT Sites manifest for the
original deployment is excluded from this export.

The owner can read enquiries from the private D1 leads table using Sites
database tools. There is no public records endpoint. The company Gmail link
provides direct contact. The form does not send automatic email notifications.

For the next client, confirm scope and fee in writing and issue a company
invoice. Confirm the company can actually receive an international payment
before sending any checkout link. Never put payment credentials in this repo.
