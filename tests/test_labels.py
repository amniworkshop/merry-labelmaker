import labels


def test_catalog_ids_are_unique():
    ids = [item["id"] for item in labels.LABELS]
    assert ids
    assert len(ids) == len(set(ids))


def test_default_label_is_avery_5160():
    layout = labels.get(labels.DEFAULT_ID)
    assert layout["id"] == "avery-5160"
    assert layout["cols"] == 3
    assert layout["rows"] == 10
    assert layout["w"] == 2.625
    assert layout["h"] == 1.0


def test_unknown_label_falls_back_to_default():
    assert labels.get("does-not-exist")["id"] == labels.DEFAULT_ID


def test_custom_layout_uses_entered_size():
    layout = labels.get("custom", {"page": "letter", "cols": 2, "rows": 5, "w": 4, "h": 2, "gap_x": 0.1, "gap_y": 0.2})
    assert layout["id"] == "custom"
    assert layout["cols"] == 2
    assert layout["rows"] == 5
    assert layout["hp"] == 4.1
    assert layout["vp"] == 2.2


def test_a4_layouts_use_a4_page_size():
    layout = labels.get("avery-a4-l7160")
    assert layout["page"][0] > 8
    assert layout["page"][1] > 11
