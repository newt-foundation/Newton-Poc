package trm_sanctions_check

default allow := false

# Allow the transaction if TRM reports the address is not sanctioned
allow if {
    data.data.is_sanctioned == false
}
