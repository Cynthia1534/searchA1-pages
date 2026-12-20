import unittest
from validate_pages import valid_post_url


class PromptooxWorkURLs(unittest.TestCase):
    def test_exact_published_id_and_pretty_alias(self):
        for url in ['https://promptoox.com/prompt.php?id=5242',
                    'https://promptoox.com/prompt/indian-couple/5242']:
            self.assertTrue(valid_post_url('other', url), url)

    def test_no_indexes_redirects_duplicate_ids_or_spoofed_hosts(self):
        for url in ['https://promptoox.com/', 'https://promptoox.com/search?q=couple',
                    'https://promptoox.com/prompt.php', 'https://promptoox.com/prompt.php?id=0',
                    'https://promptoox.com/prompt.php?id=5242&id=7059',
                    'https://promptoox.com/prompt.php?id=5242&redirect=x',
                    'https://promptoox.com/prompt.php?id=5242#crop',
                    'https://promptoox.com.evil.example/prompt.php?id=5242',
                    'http://promptoox.com/prompt.php?id=5242',
                    'https://user@promptoox.com/prompt.php?id=5242']:
            self.assertFalse(valid_post_url('other', url), url)
