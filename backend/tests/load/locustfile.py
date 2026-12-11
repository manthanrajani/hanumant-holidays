"""Read-heavy browse traffic, like the real site: `make load`, then open http://localhost:8089."""

import random

from locust import HttpUser, between, task

SEARCHES = ["kashmir", "goa", "dubai", "char dham", "kerala", "bali"]


class Visitor(HttpUser):
    wait_time = between(1, 3)

    def on_start(self) -> None:
        packages = self.client.get("/api/v1/packages?page_size=50").json()["items"]
        self.slugs = [p["slug"] for p in packages] or ["missing"]

    @task(5)
    def home(self) -> None:
        self.client.get("/api/v1/packages/featured")
        self.client.get("/api/v1/testimonials")

    @task(4)
    def listing(self) -> None:
        self.client.get("/api/v1/packages", params={"sort": random.choice(["popular", "price_asc", "newest"])})

    @task(6)
    def detail(self) -> None:
        self.client.get(f"/api/v1/packages/{random.choice(self.slugs)}", name="/api/v1/packages/[slug]")

    @task(2)
    def search(self) -> None:
        self.client.get("/api/v1/search/suggest", params={"q": random.choice(SEARCHES)}, name="/api/v1/search/suggest")
