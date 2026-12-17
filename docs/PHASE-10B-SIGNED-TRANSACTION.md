# Signed operator transaction
Synthetic-only signed provisioning/recovery transaction consumes nonce in same registry CAS as credential mutation. Production site rejected. No remote adapter or production authorization. Regression covers concurrent provisioning and replay; signed recovery branch still requires dedicated tests and encrypted CLI integration.
