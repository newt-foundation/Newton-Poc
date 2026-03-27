package cryptoco_kyc

import future.keywords

default allow := false

allow if {
    data.data.kyc_passed == true
}
