import pytest

from gateway import lab_sql
from gateway.lab_sql import Rejected, execute, insight_ok, pick_chart, validate


@pytest.fixture(scope="module")
def db(tmp_path_factory):
    return lab_sql.build_db(tmp_path_factory.mktemp("lab") / "sales.db")


@pytest.mark.parametrize(
    "sql",
    [
        "DELETE FROM orders",
        "UPDATE products SET unit_price = 0",
        "DROP TABLE customers",
        "SELECT 1; DROP TABLE customers",
        "PRAGMA table_info(orders)",
        "ATTACH DATABASE 'x.db' AS x",
        "SELECT * FROM sqlite_master",
        "SELECT * FROM main.customers",
        "SELECT * FROM _meta",
        "WITH x AS (SELECT 1) INSERT INTO orders SELECT * FROM x",
        "SELEC name FROM customers",
    ],
)
def test_rejects_unsafe_or_invalid(sql):
    with pytest.raises(Rejected):
        validate(sql)


def test_adds_limit_and_allows_ctes_and_unions():
    tree, checks = validate("WITH m AS (SELECT region FROM customers) SELECT region, COUNT(*) n FROM m GROUP BY region")
    assert "LIMIT 200" in tree.sql(dialect="sqlite")
    assert any("Added LIMIT" in c for c in checks)
    tree, _ = validate("SELECT name FROM customers UNION SELECT name FROM products")
    assert tree.sql(dialect="sqlite").rstrip().endswith("LIMIT 200")
    tree, checks = validate("SELECT name FROM products LIMIT 5")
    assert "LIMIT 5" in tree.sql(dialect="sqlite") and any("Has a LIMIT" in c for c in checks)


def test_transpiles_to_other_dialects():
    tree, _ = validate("SELECT strftime('%Y-%m', order_date) AS month, COUNT(*) AS n FROM orders GROUP BY 1")
    out = lab_sql.transpile(tree)
    assert {"PostgreSQL", "Snowflake", "BigQuery", "SQL Server", "MySQL"} <= set(out)
    assert "TO_CHAR" in out["PostgreSQL"] or "FORMAT" in out["PostgreSQL"].upper()


def test_sample_data_is_deterministic_and_sane(db, tmp_path):
    again = lab_sql.build_db(tmp_path / "again.db")
    q = "SELECT COUNT(*), ROUND(SUM(quantity * unit_price), 2) FROM order_items"
    assert execute(q, db)["rows"] == execute(q, again)["rows"]
    months = execute("SELECT COUNT(DISTINCT strftime('%Y-%m', order_date)) FROM orders", db)["rows"][0][0]
    assert months == 23
    assert {t["name"] for t in lab_sql.schema_info(db)} == set(lab_sql.TABLES)


def test_sandbox_blocks_what_validation_might_miss(db):
    with pytest.raises(Rejected, match="outside"):
        execute("SELECT value FROM _meta", db)  # authorizer, even without sqlglot
    with pytest.raises(Exception):  # noqa: B017 - read-only connection refuses writes
        execute("DELETE FROM orders", db)
    with pytest.raises(Rejected, match="longer"):
        execute("WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c) SELECT COUNT(*) FROM c", db)
    with pytest.raises(Exception):  # noqa: B017 - a CTE can't borrow a system table's name to read it
        execute("WITH sqlite_master AS (SELECT * FROM sqlite_master) SELECT * FROM sqlite_master", db)
    res = execute("SELECT customer_id FROM customers", db)
    assert len(res["rows"]) == lab_sql.MAX_ROWS and res["truncated"]


def test_chart_choice_is_checked_against_the_result():
    monthly = {"columns": ["month", "revenue"], "rows": [["2026-01", 10.0], ["2026-02", 12.0], ["2026-03", 9.0], ["2026-04", 14.0]]}
    assert pick_chart({"type": "pie", "x": "month", "y": ["revenue"]}, monthly) == {"type": "line", "x": "month", "y": ["revenue"]}
    cats = {"columns": ["category", "revenue"], "rows": [["Tents", 5.0], ["Footwear", 3.0]]}
    assert pick_chart({"type": "line", "x": "nope", "y": ["ghost"]}, cats) == {"type": "bar", "x": "category", "y": ["revenue"]}
    assert pick_chart({"type": "bar"}, {"columns": ["total"], "rows": [[42]]}) == {"type": "none"}
    grid = {"columns": ["region", "channel", "revenue"], "rows": [["North", "Online", 5.0], ["North", "Retail", 2.0], ["South", "Online", 4.0]]}
    assert pick_chart({"type": "bar", "x": "region", "y": ["revenue"]}, grid) == {"type": "bar", "x": "region", "y": ["revenue"], "series": "channel"}
    by_month = {"columns": ["channel", "month", "n"], "rows": [[c, f"2026-0{m}", m] for c in ("Online", "Retail") for m in range(1, 6)]}
    assert pick_chart(None, by_month) == {"type": "line", "x": "month", "y": ["n"], "series": "channel"}
    rates = {"columns": ["category", "return_rate"], "rows": [["Tents", 0.06], ["Apparel", 0.07]]}
    assert pick_chart({"type": "pie", "x": "category", "y": ["return_rate"]}, rates)["type"] == "bar"
    counts = {"columns": ["channel", "orders"], "rows": [["Online", 50], ["Retail", 30], ["Partner", 20]]}
    assert pick_chart({"type": "pie", "x": "channel", "y": ["orders"]}, counts)["type"] == "pie"


def test_insight_numbers_must_come_from_the_result():
    result = {"columns": ["category", "revenue", "share"], "rows": [["Tents", 1234500.0, 0.312], ["Footwear", 845000.0, 0.21]]}
    assert insight_ok("Tents lead with ₹12,34,500, about 31.2% of revenue.", result)
    assert insight_ok("Tents bring in ₹12.3 lakh, ahead of Footwear at ₹8.45 lakh.", result)
    assert insight_ok("The top 2 categories are Tents and Footwear.", result)
    assert not insight_ok("Tents grew 48% year on year.", result)
    assert not insight_ok("Tents earned ₹20 lakh.", result)
    big = {"columns": ["region", "revenue"], "rows": [["South", 14461773.0], ["West", 13008420.0]]}
    assert not insight_ok("South generated ₹14.5 lakh.", big)  # it is 1.45 crore: units must match
    assert insight_ok("South generated ₹1.45 crore, West ₹130 lakh; together ₹2.75 crore (53% from South).", big)


def test_facts_are_computed_and_formatted_in_indian_units():
    res = {"columns": ["region", "revenue"], "rows": [["South", 14461773.0], ["West", 13008420.0], ["East", 4000000.0]]}
    lines, derived = lab_sql.facts(res, {"type": "bar", "x": "region", "y": ["revenue"]})
    assert "highest revenue: South at ₹1.45 crore" in lines
    assert "lowest revenue: East at ₹40.0 lakh" in lines
    assert any("total revenue across these 3 rows: ₹3.15 crore" == x for x in lines)
    assert insight_ok("South leads with ₹1.45 crore, 46% of the ₹3.15 crore total.", res, derived)
    assert not insight_ok("South leads with ₹1.45 crore, 60% of the total.", res, derived)
    assert lab_sql._indian(12345678) == "1,23,45,678"
    rates = {"columns": ["category", "return_rate"], "rows": [["Tents", 0.052], ["Apparel", 0.061]]}
    assert "highest return_rate: Apparel at 6.1%" in lab_sql.facts(rates, {"type": "bar", "x": "category", "y": ["return_rate"]})[0]


def test_facts_follow_the_column_the_question_asks_about():
    res = {"columns": ["category", "profit", "margin"], "rows": [["Tents", 7390000.0, 0.31], ["Footwear", 5300000.0, 0.39]]}
    lines, _ = lab_sql.facts(res, {"type": "bar", "x": "category", "y": ["profit"]}, "Which category has the best profit margin?")
    assert lines[0] == "highest margin: Footwear at 39.0%"
    lines, _ = lab_sql.facts(res, {"type": "bar", "x": "category", "y": ["margin"]}, "Which category made the most profit?")
    assert lines[0].startswith("highest profit: Tents")
