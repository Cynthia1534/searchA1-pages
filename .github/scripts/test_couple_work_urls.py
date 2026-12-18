import unittest

from validate_pages import valid_post_url


class CoupleWorkURLs(unittest.TestCase):
    def test_specific_inspected_work_paths(self):
        for url in [
            'https://pixabay.com/illustrations/ai-generated-couple-bride-groom-8602244/',
            'https://creator.nightcafe.studio/creation/SaYXyMM9ksDM6uwPh6cX',
            'https://creator.nightcafe.studio/creation/SaYXyMM9ksDM6uwPh6cX/monsoon-wedding',
        ]:
            with self.subTest(url=url):
                self.assertTrue(valid_post_url('other', url))

    def test_profiles_search_downloads_and_spoofed_hosts_rejected(self):
        for url in [
            'https://pixabay.com/',
            'https://pixabay.com/images/search/couple/',
            'https://pixabay.com/illustrations/',
            'https://pixabay.com/users/artist-1234/',
            'https://pixabay.com/illustrations/couple-8602244/?download=1',
            'https://pixabay.com/illustrations/couple-8602244/#redirect',
            'https://pixabay.com.evil.test/illustrations/couple-8602244/',
            'https://user:pass@pixabay.com/illustrations/couple-8602244/',
            'https://creator.nightcafe.studio/',
            'https://creator.nightcafe.studio/u/artist',
            'https://creator.nightcafe.studio/creation/not-a-work',
            'https://creator.nightcafe.studio/creation/SaYXyMM9ksDM6uwPh6cX?download=1',
            'https://creator.nightcafe.studio.evil.test/creation/SaYXyMM9ksDM6uwPh6cX',
        ]:
            with self.subTest(url=url):
                self.assertFalse(valid_post_url('other', url))
