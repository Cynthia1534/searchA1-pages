import unittest
from validate_pages import valid_post_url
class MagnificWorkUrlTests(unittest.TestCase):
    def test_exact_ai_photo_work_paths(self):
        for host in ['magnific.com','www.magnific.com']:
            for kind in ['free','premium']:
                self.assertTrue(valid_post_url('other','https://'+host+'/'+kind+'-ai-image/indian-family_77000897.htm'))
    def test_catalogue_download_and_modified_work_urls_fail(self):
        root='https://www.magnific.com'
        for url in [root,root+'/search?query=family',root+'/premium-photo/family_123.jpg',root+'/free-ai-image/family_0.htm',root+'/free-ai-image/family_1.htm?download=1',root+'/free-ai-image/family_1.htm#image','http://www.magnific.com/free-ai-image/family_1.htm','https://user@www.magnific.com/free-ai-image/family_1.htm','https://www.magnific.com.evil.test/free-ai-image/family_1.htm']:
            with self.subTest(url=url): self.assertFalse(valid_post_url('other',url))
