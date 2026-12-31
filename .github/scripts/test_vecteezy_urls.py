import unittest
from validate_pages import valid_post_url

class VecteezyWorkUrlTests(unittest.TestCase):
    def test_specific_photo_work_urls(self):
        for host in ['www.vecteezy.com', 'vecteezy.com']:
            self.assertTrue(valid_post_url('other', 'https://' + host + '/photo/65821894-happy-indian-family-with-trophy-on-white-background'))
    def test_catalogues_nonphoto_and_modified_urls_fail(self):
        root='https://www.vecteezy.com'
        for url in [root, root+'/free-photos/indian-family', root+'/video/123-family', root+'/photo/0-family', root+'/photo/1-family?crop=1', root+'/photo/1-family#image', 'http://www.vecteezy.com/photo/1-family', 'https://user@www.vecteezy.com/photo/1-family', 'https://www.vecteezy.com.evil.test/photo/1-family']:
            with self.subTest(url=url): self.assertFalse(valid_post_url('other', url))
