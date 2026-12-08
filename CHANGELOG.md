# Changelog

## 1.9.0 - 2026-12-08

- Add optional delivery notes to orders.
- Add order channel support (`web` and `app`) to orders.
- Add menu item tags and include them in the weekly menu response.

## 1.8.0 - 2026-11-10

- Add graceful shutdown handling for the API and queue worker.
- Update documentation for local setup, commands, and environment variables.

## 1.7.0 - 2026-07-08

- Add server-rendered storefront service.
- Add synthetic traffic monitor script.
- Add Dockerfile, local Docker Compose setup, and container publish workflow.

## 1.6.0 - 2026-02-11

- Initial API for weekly menus and orders.
- Add SQL migration runner and deterministic database seed script.
- Add BullMQ orders queue and background billing worker.
