import paths


def test_source_checkout_keeps_user_files_in_the_project():
    assert paths.frozen() is False
    assert paths.STATIC.name == "static"
    assert paths.FONTS.name == "fonts"
    assert paths.SAMPLES.joinpath("nice_list.csv").exists()
    assert paths.DATA.exists()
    assert paths.OUT.exists()
